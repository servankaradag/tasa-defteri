import { ICON_NAMES, drawIcon, sanitizeIconName } from './icon-registry.js';
import {
  clamp01,
  lerp as mpLerp,
  isGsapActive,
  resolveEase,
  enterBlock,
  popEmphasis,
  drawStroke,
  staggerProgress,
  exitFade,
  cinematicCameraEase,
  computeDeterministicSeed,
  resolveBeatTime,
  drawOnDrawable,
  boilSeed,
  ambientMicroDrift,
} from './motion-physics.js';
import { drawHatchWipe, drawAmbientGlow, drawMicroLife } from './illustrative-fx.js';
import * as realisticUiKit from './realistic-ui-kit.js';
import { getCustomScene, listCustomScenes, registerCustomScene, registerCustomScenePack } from './custom-scenes/registry.js';

const WIDTH = 1920;
const HEIGHT = 1080;

// Centralized 3-Role Local Signature Typography (V3.4 — Zero Google Fonts / CDN)
const FONTS = {
  display: '"Newsreader", Georgia, serif',
  body: '"IBM Plex Sans", system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
};

/**
 * Builds a clean Canvas font string locked strictly to installed static local .woff2 weights:
 * - display (Newsreader): 600 | 700, normal | italic
 * - body (IBM Plex Sans): 400 | 500 | 600 | 700, normal
 * - mono (IBM Plex Mono): 400 | 500 | 600, normal
 */
function fontSpec(role, sizePx, weight = null, style = '') {
  const px = Math.max(10, Math.round(Number(sizePx) || 24));
  const wNum = Number(weight);
  if (role === 'display') {
    const w = Number.isFinite(wNum) && wNum <= 600 ? 600 : 700;
    const st = style === 'italic' ? 'italic ' : '';
    return `${st}${w} ${px}px ${FONTS.display}`;
  }
  if (role === 'mono') {
    const w = !Number.isFinite(wNum) ? 600 : wNum <= 450 ? 400 : wNum <= 550 ? 500 : 600;
    return `${w} ${px}px ${FONTS.mono}`;
  }
  const w = !Number.isFinite(wNum) ? 600 : wNum <= 450 ? 400 : wNum <= 550 ? 500 : wNum <= 650 ? 600 : 700;
  return `${w} ${px}px ${FONTS.body}`;
}

window.__V2_FONTS__ = FONTS;
window.__V2_ICON_NAMES__ = ICON_NAMES;
window.__V2_CUSTOM_SCENES__ = listCustomScenes();
window.registerCustomScene = registerCustomScene;
window.registerCustomScenePack = (packDefs) => {
  const n = registerCustomScenePack(packDefs);
  window.__V2_CUSTOM_SCENES__ = listCustomScenes();
  return n;
};
window.__V2_GSAP_ACTIVE__ = isGsapActive();
let _activeSceneSeed = 42;

const COLORS = {
  bgCenter: '#1A1C21',
  bgOuter: '#121316',
  surface: '#17191E',
  paper: '#F2EFE9',
  border: 'rgba(242, 239, 233, 0.11)',
  grid: 'rgba(242, 239, 233, 0.036)',
  text: '#F2EFE9',
  muted: '#9A9DA6',
  amber: '#E5A93C',
  danger: '#D93829',
  dangerBright: '#F05545',
  chromaGreen: '#00FF00',
};

const THEMES = {
  dark_slate: {
    name: 'dark_slate',
    isLight: false,
    bgCenter: '#1A1C21',
    bgOuter: '#121316',
    surface: '#17191E',
    cardFill: 'rgba(23, 25, 30, 0.92)',
    cardBorder: 'rgba(242, 239, 233, 0.14)',
    text: '#F2EFE9',
    muted: '#9A9DA6',
    grid: 'rgba(242, 239, 233, 0.036)',
    frameStroke: 'rgba(255, 255, 255, 0.06)',
    axisLine: 'rgba(255, 255, 255, 0.28)',
    dashLine: 'rgba(255, 255, 255, 0.08)',
    barTrack: 'rgba(242, 239, 233, 0.10)',
    barMuted: '#3A3F4B',
    accent: '#E5A93C',
    danger: '#D93829',
    dangerBright: '#F05545',
    badgeFill: 'rgba(229, 169, 60, 0.12)',
    badgeStroke: 'rgba(229, 169, 60, 0.48)',
  },
  newsprint: {
    name: 'newsprint',
    isLight: true,
    bgCenter: '#F6F3ED',
    bgOuter: '#EAE4D7',
    surface: '#FAF8F4',
    cardFill: 'rgba(250, 248, 244, 0.96)',
    cardBorder: 'rgba(20, 21, 24, 0.16)',
    text: '#141518',
    muted: '#52525B',
    grid: 'rgba(20, 21, 24, 0.048)',
    frameStroke: 'rgba(20, 21, 24, 0.10)',
    axisLine: 'rgba(20, 21, 24, 0.34)',
    dashLine: 'rgba(20, 21, 24, 0.10)',
    barTrack: 'rgba(20, 21, 24, 0.10)',
    barMuted: '#525866',
    accent: '#C48112',
    danger: '#C92A1E',
    dangerBright: '#C92A1E',
    badgeFill: 'rgba(196, 129, 18, 0.12)',
    badgeStroke: 'rgba(196, 129, 18, 0.50)',
  },
};

function getThemePalette(props) {
  const isChroma = Boolean(props?.chromaGreen || props?.backgroundMode === 'chroma_green');
  const isTransparent = !isChroma && Boolean(props?.transparent || props?.backgroundMode === 'capcut_overlay');
  if (!isTransparent && !isChroma && props?.theme === 'newsprint') {
    return THEMES.newsprint;
  }
  return THEMES.dark_slate;
}

let _activeLang = 'en';
let _activeTone = 'documentary';
let _activeProps = {};

/**
 * V4.2 Currency Normalization: NEVER allow double Turkish currency ("₺50.000 TL" -> "50.000 TL").
 */
function normalizeCurrencyDisplay(str) {
  let s = String(str || '');
  if (!s) return '';
  s = s.replace(/₺\s*([\d.,]+(?:\s*(?:bin|milyon|milyar|K|M|B))?)\s*(?:TL|₺)\b/giu, '$1 TL');
  s = s.replace(/₺\s*₺/g, '₺');
  s = s.replace(/\bTL\s+TL\b/giu, 'TL');
  return s;
}

/**
 * Locale-aware number formatter:
 * - lang === 'tr': 4+ digit integers use Turkish dot grouping (5.500, 10.000) and comma decimals
 * - lang === 'en': English comma grouping (5,500, 10,000) and dot decimals
 * - Never inserts thousands separators into standalone calendar years (1900..2099) without affixes.
 * - V4.2: Eliminates double currency ("₺50.000 TL" -> "50.000 TL").
 */
function formatLocaleNumber(val, { prefix = '', suffix = '', decimals = null, useCommas = true, lang = null } = {}) {
  const num = Number(val);
  const safeNum = Number.isFinite(num) ? num : 0;
  let dec = 0;
  if (decimals !== null && decimals !== undefined && decimals !== '') {
    const parsedDec = Number(decimals);
    if (Number.isFinite(parsedDec)) dec = Math.max(0, Math.min(4, Math.floor(parsedDec)));
  } else if (!Number.isInteger(safeNum)) {
    dec = 1;
  }
  const rounded = dec === 0 ? Math.round(safeNum) : Number(safeNum.toFixed(dec));
  const isStandaloneYear = dec === 0 && !prefix && !suffix && rounded >= 1900 && rounded <= 2099;
  const resolvedLang = String(lang || _activeLang || 'en').toLowerCase();
  const locale = resolvedLang === 'tr' ? 'tr-TR' : 'en-US';
  const numStr =
    useCommas && !isStandaloneYear
      ? rounded.toLocaleString(locale, { minimumFractionDigits: dec, maximumFractionDigits: dec })
      : dec > 0 && resolvedLang === 'tr'
        ? rounded.toFixed(dec).replace('.', ',')
        : rounded.toFixed(dec);
  let cleanPrefix = String(prefix || '');
  let cleanSuffix = String(suffix || '');
  // V4.2: If prefix has "₺" AND suffix already has "TL"/"lira"/"₺", strip duplicate "₺" prefix
  if (/₺/.test(cleanPrefix) && /(?:TL|lira|₺)/iu.test(cleanSuffix)) {
    cleanPrefix = cleanPrefix.replace(/₺\s*/g, '');
  }
  // V3.8: Guarantee single space before word units ("99.500 Kişi", "38.500 TL") while keeping tight %, x, +, K/M/B
  if (cleanSuffix && !/^\s/.test(cleanSuffix) && /^[a-zA-ZçğıöşüÇĞİÖŞÜ]{2,}/.test(cleanSuffix)) {
    cleanSuffix = ` ${cleanSuffix}`;
  }
  return normalizeCurrencyDisplay(`${cleanPrefix}${numStr}${cleanSuffix}`);
}

/**
 * Formats numbers cleanly without forcing ".0%" — respects explicit prefix, suffix, decimals & active locale.
 */
function formatMetricNumber(val, opts = {}) {
  return formatLocaleNumber(val, opts);
}

/**
 * Formats 4+ digit numbers inside prose/text cards consistently per language (5500 / 5,500 -> 5.500 in TR, 5,500 in EN)
 * while preserving calendar years (1900..2099), versions (v3.3), decimals ($10.50), ports (:3001) and dimensions (1920x1080).
 */
function formatNumbersInText(text, lang = null) {
  const s = String(text || '');
  if (!s) return '';
  const resolvedLang = String(lang || _activeLang || 'en').toLowerCase();
  const isTr = resolvedLang === 'tr';

  if (isTr) {
    // 1) Convert English comma-grouped thousands (e.g. 5,500 or 10,000) to Turkish dot grouping (5.500, 10.000)
    let out = s.replace(/(^|[\s(₺$€£])(\d{1,3}(?:,\d{3})+)(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
      return `${pre}${digits.replace(/,/g, '.')}`;
    });
    // 2) Format bare 4+ digit numbers (e.g. 5500 -> 5.500) unless standalone year 1900..2099, port, version or decimal
    out = out.replace(/(^|[\s(₺$€£])(\d{4,})(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
      const n = Number(digits);
      if (digits.length === 4 && n >= 1900 && n <= 2099) return m;
      return `${pre}${n.toLocaleString('tr-TR')}`;
    });
    return normalizeCurrencyDisplay(out);
  }

  // English: format bare 4+ digit integers (e.g. 5500 -> 5,500) while preserving years 1900..2099, versions, decimals, ports
  return normalizeCurrencyDisplay(s.replace(/(^|[\s($€£₺])(\d{4,})(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
    const n = Number(digits);
    if (digits.length === 4 && n >= 1900 && n <= 2099) return m;
    return `${pre}${n.toLocaleString('en-US')}`;
  }));
}

/**
 * Draws tabular/monospaced-slot digits centered at (cx, cy) so rolling counters never jitter horizontally.
 */
function drawTabularNumber(text, cx, cy) {
  const str = String(text || '');
  const digitW = ctx.measureText('8').width * 1.02;
  const chars = Array.from(str);
  const widths = chars.map((ch) => {
    if (ch >= '0' && ch <= '9') return digitW;
    return Math.max(ctx.measureText(ch).width, digitW * 0.34);
  });
  const totalW = widths.reduce((a, b) => a + b, 0);
  let cursorX = cx - totalW / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'center';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX + widths[i] / 2, cy);
    cursorX += widths[i];
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

const canvas = document.getElementById('stage16x9');
const ctx = canvas.getContext('2d');

const lerp = (a, b, t) => mpLerp(a, b, clamp01(t));
const easeOutCubic = (t) => resolveEase('power3.out')(clamp01(t));
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));

/**
 * GSAP-backed spring overshoot easing (deterministic back.out for cards, icons & badges).
 */
function easeOutBack(t, overshoot = 1.4) {
  return resolveEase(`back.out(${overshoot})`)(clamp01(t));
}

/**
 * Subtle broadcast spring easing powered by GSAP back.out for editorial cards, bars & hero numbers.
 */
function easeSpring(t, overshoot = 1.15) {
  return easeOutBack(t, overshoot);
}

/**
 * Applies soft editorial drop shadow under primary cards (kept subtle & clean in both themes).
 */
function applyCardShadow(theme = THEMES.dark_slate) {
  ctx.shadowColor = theme?.isLight ? 'rgba(20, 21, 24, 0.20)' : 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 16;
}

function clearShadow() {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/**
 * Centralized V4.3.1 Editorial Card Surface helper:
 * - Dark theme: subtle deep gradient (#1C232E -> #10141C), 1px top inner glass highlight, layered soft shadow
 * - Accent borders (amber/danger): luminous diagonal gradient stroke + soft outer glow (ProRes alpha-safe)
 * - Light theme: crisp warm surface with subtle 1px rgba(20,20,20,0.08) perimeter border
 */
function drawEditorialCardSurface(x, y, w, h, r, th, opts = {}) {
  realisticUiKit.drawElevatedSurface(ctx, x, y, w, h, {
    theme: Boolean(th?.isLight),
    radius: r ?? 24,
    shadowStrength: opts.shadowStrength ?? (th?.isLight ? 0.85 : 1.0),
    borderColor: opts.borderColor,
    accentVariant: opts.accentVariant,
    borderWidth: opts.borderWidth ?? (opts.borderColor || opts.accentVariant ? 2.0 : 1.25),
    accentBarColor: opts.accentBarColor,
    accentBarWidth: opts.accentBarWidth,
    glow: opts.glow,
    glowBlur: opts.glowBlur,
    elevated: opts.elevated,
  });
}

/**
 * Damped harmonic spring curve settling cleanly to 1.0 with subtle overshoot.
 */
function springEase(t, damping = 6.2, freq = 10.5) {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.exp(-damping * x) * Math.cos(freq * x);
}

// Local rough.js canvas instance (loaded via ./rough.min.js)
const rc = typeof window !== 'undefined' && window.rough ? window.rough.canvas(canvas) : null;

// Deterministic offscreen film grain tile (256x256) for subtle 4-5% cinema texture
const GRAIN_TILE_SIZE = 256;
const grainTile = (() => {
  const off = document.createElement('canvas');
  off.width = GRAIN_TILE_SIZE;
  off.height = GRAIN_TILE_SIZE;
  const gctx = off.getContext('2d');
  const imgData = gctx.createImageData(GRAIN_TILE_SIZE, GRAIN_TILE_SIZE);
  const d = imgData.data;
  let seed = 133791;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 0xff;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  gctx.putImageData(imgData, 0, 0);
  return off;
})();

/**
 * Draws subtle 4.5% matte film grain across the frame with 24fps organic shimmer.
 * When clipToContent is true (transparent ProRes 4444 overlay), grain stays strictly inside
 * drawn foreground pixels via source-atop so empty background remains 100% pure alpha 0.
 */
function drawFilmGrain(currentMs, opacity = 0.045, clipToContent = false) {
  if (opacity <= 0) return;
  const step = Math.floor(currentMs / 42);
  const ox = -((step * 73) % GRAIN_TILE_SIZE);
  const oy = -((step * 131) % GRAIN_TILE_SIZE);

  ctx.save();
  if (clipToContent) {
    ctx.globalCompositeOperation = 'source-atop';
  }
  ctx.globalAlpha = opacity;
  for (let y = oy; y < HEIGHT; y += GRAIN_TILE_SIZE) {
    for (let x = ox; x < WIDTH; x += GRAIN_TILE_SIZE) {
      ctx.drawImage(grainTile, x, y);
    }
  }
  ctx.restore();
}

// External SVG/PNG logo cache loaded from /logos/<id>.{svg,png,webp}
const loadedLogos = new Map();
// External evidence/article image cache for headline_card
const loadedImages = new Map();
// 2D Sheep Mascot pose cache loaded from /assets/sheep/sheep-{1..5}.png
const MASCOT_POSE_FILES = {
  skeptical: 'sheep-1.png',
  working: 'sheep-2.png',
  curious: 'sheep-3.png',
  panic: 'sheep-4.png',
  fleeced: 'sheep-5.png',
};
const loadedMascots = new Map();

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Preloads external SVG/PNG brand logos from assets/logos/ via the graphics HTTP server.
 */
window.preloadLogos = async function preloadLogos(ids = []) {
  await Promise.all(
    ids.map(async (rawId) => {
      const id = String(rawId || '').trim().toLowerCase();
      if (!id || loadedLogos.has(id)) return;

      const candidates = [
        `/logos/${encodeURIComponent(id)}.svg`,
        `/logos/${encodeURIComponent(id)}.png`,
        `/logos/${encodeURIComponent(id)}.webp`,
      ];
      for (const url of candidates) {
        const img = await loadImage(url);
        if (img && img.naturalWidth > 0) {
          loadedLogos.set(id, img);
          return;
        }
      }
      loadedLogos.set(id, null);
    })
  );
};

/**
 * Preloads external evidence/article images for headline_card templates.
 */
window.preloadImages = async function preloadImages(entries = []) {
  await Promise.all(
    entries.map(async ({ key, url }) => {
      if (!key || loadedImages.has(key)) return;
      const img = await loadImage(url);
      loadedImages.set(key, img && img.naturalWidth > 0 ? img : null);
    })
  );
};

/**
 * Preloads 2D Sheep Mascot transparent PNG poses from /assets/sheep/.
 */
window.preloadMascots = async function preloadMascots(poses = []) {
  await Promise.all(
    poses.map(async (rawPose) => {
      const pose = String(rawPose || '').trim().toLowerCase();
      const file = MASCOT_POSE_FILES[pose];
      if (!file || loadedMascots.has(pose)) return;
      const img = await loadImage(`/assets/sheep/${file}`);
      loadedMascots.set(pose, img && img.naturalWidth > 0 ? img : null);
    })
  );
};

// ============================================================================
// ROUGH.JS HAND-DRAWN EMPHASIS (Circles, Arrows, Underlines)
// ============================================================================

function drawRoughCircle(cx, cy, w, h, opts = {}) {
  const progress = clamp01(opts.progress ?? 1);
  if (progress <= 0.01) return;

  const color = opts.color || COLORS.danger;
  const strokeWidth = opts.strokeWidth || 4.8;
  const seed = opts.seed || 42;
  // V4.3.1: Generous breathing room so the ellipse NEVER touches digit/currency corners ("3", "L", "%")
  const padX = Number.isFinite(Number(opts.padX)) ? Number(opts.padX) : 38;
  const padY = Number.isFinite(Number(opts.padY)) ? Number(opts.padY) : 26;
  const ew = w + padX;
  const eh = h + padY;
  const rx = ew / 2;
  const ry = eh / 2;
  const clipPad = Math.max(64, padX + 28);

  const isDangerCol =
    color === COLORS.danger ||
    color === THEMES.dark_slate.danger ||
    color === THEMES.newsprint.danger ||
    /d93829|c92a1e|ef4444|dc2626|ff5252|ff6b6b/i.test(String(color));
  const strokeColor = isDangerCol ? '#FF5A5A' : color;
  const glowColor = isDangerCol ? 'rgba(255, 82, 82, 0.30)' : 'rgba(255, 190, 66, 0.30)';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Animated radial wipe clip so the hand-drawn ellipse draws around the number smoothly
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  const startAng = -Math.PI * 0.72;
  const sweepAng = Math.PI * 2 * easeOutCubic(progress);
  ctx.arc(cx, cy, Math.hypot(rx + clipPad, ry + clipPad), startAng, startAng + sweepAng);
  ctx.closePath();
  ctx.clip();

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 16;

  if (rc) {
    // Primary hand-drawn luminous pen loop
    rc.ellipse(cx, cy, ew, eh, {
      stroke: strokeColor,
      strokeWidth,
      roughness: 1.55,
      bowing: 1.5,
      seed,
    });
    // Subtle variable-weight secondary pen echo for natural ink/marker softness
    ctx.save();
    ctx.globalAlpha *= 0.48;
    ctx.shadowBlur = 8;
    rc.ellipse(cx + 2, cy - 1, ew + 6, eh + 4, {
      stroke: isDangerCol ? '#FF8A8A' : '#FFD166',
      strokeWidth: Math.max(1.8, strokeWidth * 0.48),
      roughness: 1.8,
      bowing: 1.4,
      seed: seed + 17,
    });
    ctx.restore();
  } else {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoughArrow(fromX, fromY, toX, toY, opts = {}) {
  const progress = clamp01(opts.progress ?? 1);
  if (progress <= 0.01) return;

  const color = opts.color || COLORS.danger;
  const strokeWidth = opts.strokeWidth || 5;
  const seed = opts.seed || 77;
  const curveLift = opts.curveLift ?? -46;

  const midX = (fromX + toX) / 2;
  const midY = (fromY + toY) / 2 + curveLift;

  // Sample quadratic curve up to `progress`
  const steps = Math.max(4, Math.round(16 * easeOutCubic(progress)));
  const maxT = easeOutCubic(progress);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * maxT;
    const inv = 1 - t;
    const px = inv * inv * fromX + 2 * inv * t * midX + t * t * toX;
    const py = inv * inv * fromY + 2 * inv * t * midY + t * t * toY;
    pts.push([px, py]);
  }

  ctx.save();
  ctx.shadowColor = color === COLORS.danger ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255, 170, 0, 0.35)';
  ctx.shadowBlur = 10;

  if (rc && pts.length >= 2) {
    rc.curve(pts, {
      stroke: color,
      strokeWidth,
      roughness: 1.6,
      bowing: 1.2,
      seed,
    });
  } else if (pts.length >= 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  // Draw hand-drawn arrowhead once shaft reaches 75%+
  if (progress > 0.72 && pts.length >= 2) {
    const headP = clamp01((progress - 0.72) / 0.28);
    const tip = pts[pts.length - 1];
    const prev = pts[Math.max(0, pts.length - 3)];
    const angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
    const headLen = 28 * easeOutBack(headP, 1.2);
    const wingA = [
      tip[0] - headLen * Math.cos(angle - 0.52),
      tip[1] - headLen * Math.sin(angle - 0.52),
    ];
    const wingB = [
      tip[0] - headLen * Math.cos(angle + 0.52),
      tip[1] - headLen * Math.sin(angle + 0.52),
    ];

    if (rc) {
      rc.line(tip[0], tip[1], wingA[0], wingA[1], {
        stroke: color,
        strokeWidth: strokeWidth + 0.5,
        roughness: 1.4,
        seed: seed + 1,
      });
      rc.line(tip[0], tip[1], wingB[0], wingB[1], {
        stroke: color,
        strokeWidth: strokeWidth + 0.5,
        roughness: 1.4,
        seed: seed + 2,
      });
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      ctx.moveTo(wingA[0], wingA[1]);
      ctx.lineTo(tip[0], tip[1]);
      ctx.lineTo(wingB[0], wingB[1]);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws optional rough.js hand-drawn circle and/or arrow around a target bounding box { cx, cy, w, h }.
 */
function drawRoughEmphasis(cfg, box, currentMs, defaultDelayMs = 900) {
  if (!cfg || !box) return;
  const type = typeof cfg === 'string' ? cfg : cfg.type || 'circle';
  const delayMs = Number(cfg.delayMs ?? defaultDelayMs);
  const durMs = Number(cfg.durationMs ?? 550);
  const progress = clamp01((currentMs - delayMs) / durMs);
  if (progress <= 0.01) return;

  const color = cfg.color || COLORS.danger;
  const strokeWidth = Number(cfg.strokeWidth) || 5.5;
  const seed = Number(cfg.seed) || 42;

  if (type === 'circle' || type === 'both') {
    drawRoughCircle(box.cx, box.cy, box.w, box.h, {
      color,
      strokeWidth,
      progress,
      seed,
    });
  }

  if (type === 'arrow' || type === 'both') {
    const side = cfg.arrowFrom || 'left';
    const arrowP = type === 'both' ? clamp01((currentMs - (delayMs + 180)) / durMs) : progress;
    let fx;
    let fy;
    let tx;
    let ty;
    let lift = -44;
    if (side === 'right') {
      fx = box.cx + box.w / 2 + 190;
      fy = box.cy - 95;
      tx = box.cx + box.w / 2 + 24;
      ty = box.cy - 10;
    } else if (side === 'top_left') {
      fx = box.cx - box.w / 2 - 140;
      fy = box.cy - box.h / 2 - 110;
      tx = box.cx - box.w / 3;
      ty = box.cy - box.h / 2 - 12;
      lift = -26;
    } else if (side === 'bottom_right') {
      fx = box.cx + box.w / 2 + 170;
      fy = box.cy + box.h / 2 + 95;
      tx = box.cx + box.w / 2 + 18;
      ty = box.cy + 16;
      lift = 36;
    } else {
      fx = box.cx - box.w / 2 - 190;
      fy = box.cy - 90;
      tx = box.cx - box.w / 2 - 24;
      ty = box.cy - 8;
    }
    drawRoughArrow(fx, fy, tx, ty, {
      color,
      strokeWidth,
      progress: arrowP,
      seed: seed + 13,
      curveLift: lift,
    });
  }
}

/**
 * Unified editorial accent annotation supporting:
 * "hand_circle" | "highlighter" | "underline" | "bracket" (plus backward-compatible roughEmphasis).
 */
function drawEditorialAccent(accentStyle, box, currentMs, delayMs = 850, opts = {}) {
  if (!box || accentStyle === 'none' || accentStyle === false) return;
  const style = String(accentStyle || 'hand_circle').trim().toLowerCase();
  const durMs = Number(opts.durationMs ?? 520);
  const progress = drawStroke(currentMs / 1000, delayMs / 1000, durMs / 1000);
  if (progress <= 0.01) return;

  const color = opts.color || COLORS.danger;
  const strokeWidth = Number(opts.strokeWidth) || 5;
  const seed = Number(opts.seed) ? (_activeSceneSeed + Number(opts.seed)) % 999983 + 1 : _activeSceneSeed;

  if (style === 'highlighter') {
    const isLightBg = Boolean(opts.isLight ?? _activeProps?.theme === 'newsprint');
    drawHighlighterStroke(
      box.cx - box.w / 2,
      box.cy - box.h / 2,
      box.w,
      box.h,
      progress,
      opts.highlightColor || (isLightBg ? 'rgba(245, 158, 11, 0.26)' : 'rgba(255, 190, 66, 0.20)'),
      { isLight: isLightBg, variant: opts.variant || 'amber' }
    );
    return;
  }

  if (style === 'underline') {
    const p = easeOutCubic(progress);
    const x1 = box.cx - box.w / 2;
    const x2 = x1 + box.w * p;
    const uy = box.cy + box.h / 2 + 6;
    ctx.save();
    if (rc) {
      rc.line(x1, uy, x2, uy + 2, {
        stroke: color,
        strokeWidth,
        roughness: 1.5,
        bowing: 1.4,
        seed,
      });
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      ctx.moveTo(x1, uy);
      ctx.lineTo(x2, uy);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (style === 'bracket') {
    const p = easeSpring(progress, 1.15);
    const leftX = box.cx - box.w / 2 - 14;
    const rightX = box.cx + box.w / 2 + 14;
    const topY = box.cy - box.h / 2;
    const botY = box.cy + box.h / 2;
    const arm = 24 * p;
    const halfH = ((botY - topY) / 2) * p;
    ctx.save();
    if (rc) {
      rc.line(leftX, box.cy - halfH, leftX, box.cy + halfH, { stroke: color, strokeWidth, roughness: 1.3, seed });
      rc.line(leftX, box.cy - halfH, leftX + arm, box.cy - halfH, { stroke: color, strokeWidth, roughness: 1.3, seed: seed + 1 });
      rc.line(leftX, box.cy + halfH, leftX + arm, box.cy + halfH, { stroke: color, strokeWidth, roughness: 1.3, seed: seed + 2 });
      rc.line(rightX, box.cy - halfH, rightX, box.cy + halfH, { stroke: color, strokeWidth, roughness: 1.3, seed: seed + 3 });
      rc.line(rightX, box.cy - halfH, rightX - arm, box.cy - halfH, { stroke: color, strokeWidth, roughness: 1.3, seed: seed + 4 });
      rc.line(rightX, box.cy + halfH, rightX - arm, box.cy + halfH, { stroke: color, strokeWidth, roughness: 1.3, seed: seed + 5 });
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      ctx.moveTo(leftX + arm, box.cy - halfH);
      ctx.lineTo(leftX, box.cy - halfH);
      ctx.lineTo(leftX, box.cy + halfH);
      ctx.lineTo(leftX + arm, box.cy + halfH);
      ctx.moveTo(rightX - arm, box.cy - halfH);
      ctx.lineTo(rightX, box.cy - halfH);
      ctx.lineTo(rightX, box.cy + halfH);
      ctx.lineTo(rightX - arm, box.cy + halfH);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Default: hand_circle
  drawRoughCircle(box.cx, box.cy, box.w, box.h, {
    color,
    strokeWidth,
    progress,
    seed,
  });
}

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawEditorialBackdrop(accentColor = COLORS.amber, zoomScale = 1.0, theme = THEMES.dark_slate, panX = 0, panY = 0, showGrid = false) {
  const th = theme || THEMES.dark_slate;
  ctx.save();
  if (zoomScale !== 1.0 || panX !== 0 || panY !== 0) {
    ctx.translate(WIDTH / 2 + panX, HEIGHT / 2 + panY);
    ctx.scale(zoomScale, zoomScale);
    ctx.translate(-WIDTH / 2, -HEIGHT / 2);
  }

  const grad = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 60, WIDTH / 2, HEIGHT / 2, 1180);
  grad.addColorStop(0, th.bgCenter);
  grad.addColorStop(1, th.bgOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(-140, -140, WIDTH + 280, HEIGHT + 280);

  // V4.1 Clean Canvas: background notebook/architectural grid & border lines are OFF by default (showBackgroundGrid: false)
  if (showGrid) {
    ctx.strokeStyle = th.isLight ? 'rgba(20, 21, 24, 0.026)' : 'rgba(242, 239, 233, 0.024)';
    ctx.lineWidth = 1;
    const minorStep = 30;
    ctx.beginPath();
    for (let x = -120; x < WIDTH + 120; x += minorStep) {
      ctx.moveTo(x + 0.5, -120);
      ctx.lineTo(x + 0.5, HEIGHT + 120);
    }
    for (let y = -120; y < HEIGHT + 120; y += minorStep) {
      ctx.moveTo(-120, y + 0.5);
      ctx.lineTo(WIDTH + 120, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = th.grid;
    ctx.lineWidth = 1.1;
    const majorStep = 120;
    ctx.beginPath();
    for (let x = -120; x < WIDTH + 120; x += majorStep) {
      ctx.moveTo(x + 0.5, -120);
      ctx.lineTo(x + 0.5, HEIGHT + 120);
    }
    for (let y = -120; y < HEIGHT + 120; y += majorStep) {
      ctx.moveTo(-120, y + 0.5);
      ctx.lineTo(WIDTH + 120, y + 0.5);
    }
    ctx.stroke();
  }

  if (!th.isLight) {
    const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.48, 40, WIDTH / 2, HEIGHT * 0.48, 600);
    glow.addColorStop(
      0,
      accentColor === COLORS.danger ? 'rgba(239, 68, 68, 0.11)' : 'rgba(255, 170, 0, 0.10)'
    );
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-140, -140, WIDTH + 280, HEIGHT + 280);
  }

  // Soft editorial edge vignette for depth
  const vig = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 420, WIDTH / 2, HEIGHT / 2, 1220);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, th.isLight ? 'rgba(42, 35, 24, 0.11)' : 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(-140, -140, WIDTH + 280, HEIGHT + 280);

  if (showGrid) {
    ctx.strokeStyle = th.frameStroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, WIDTH - 96, HEIGHT - 96);
  }
  ctx.restore();
}

// ============================================================================
// BRAND LOGOS (External SVG/PNG priority + Clean Vector Emblem Placeholders)
// ============================================================================

function drawBmwVectorEmblem(cx, cy, r) {
  ctx.save();
  // Outer chrome bezel
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0D0E10';
  ctx.fill();
  ctx.lineWidth = r * 0.09;
  ctx.strokeStyle = '#D1D5DB';
  ctx.stroke();

  // Inner black ring border
  const innerR = r * 0.62;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = '#9CA3AF';
  ctx.lineWidth = r * 0.04;
  ctx.stroke();

  // Classic 4 blue & white quadrants
  const drawQuad = (startAng, endAng, fill) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, innerR - r * 0.02, startAng, endAng);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  drawQuad(Math.PI, Math.PI * 1.5, '#1D74D8'); // Top-left blue
  drawQuad(Math.PI * 1.5, Math.PI * 2, '#F3F4F6'); // Top-right white
  drawQuad(0, Math.PI * 0.5, '#1D74D8'); // Bottom-right blue
  drawQuad(Math.PI * 0.5, Math.PI, '#F3F4F6'); // Bottom-left white

  // Subtle metallic cross lines
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = r * 0.028;
  ctx.beginPath();
  ctx.moveTo(cx - innerR, cy);
  ctx.lineTo(cx + innerR, cy);
  ctx.moveTo(cx, cy - innerR);
  ctx.lineTo(cx, cy + innerR);
  ctx.stroke();

  // Subtle curved monogram dots in upper ring (non-distracting authentic proportion)
  ctx.fillStyle = '#E5E7EB';
  ctx.font = fontSpec('mono', Math.round(r * 0.24), 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', cx, cy - r * 0.78);
  ctx.save();
  ctx.translate(cx - r * 0.55, cy - r * 0.55);
  ctx.rotate(-Math.PI / 4);
  ctx.fillText('B', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(cx + r * 0.55, cy - r * 0.55);
  ctx.rotate(Math.PI / 4);
  ctx.fillText('W', 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawToyotaVectorEmblem(cx, cy, rx, ry) {
  ctx.save();
  ctx.strokeStyle = '#E5E7EB';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.16)';
  ctx.shadowBlur = 12;

  // Outer oval
  ctx.lineWidth = rx * 0.095;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner vertical oval
  ctx.lineWidth = rx * 0.085;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.26, ry * 0.90, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner upper horizontal oval
  ctx.lineWidth = rx * 0.085;
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.34, rx * 0.66, ry * 0.27, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawFordVectorEmblem(cx, cy, rx, ry) {
  ctx.save();
  // Classic deep blue Ford oval with chrome double bezel
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  const blueGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  blueGrad.addColorStop(0, '#1B5AA8');
  blueGrad.addColorStop(1, '#0C3268');
  ctx.fillStyle = blueGrad;
  ctx.fill();

  ctx.lineWidth = ry * 0.11;
  ctx.strokeStyle = '#D1D5DB';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.89, ry * 0.84, 0, 0, Math.PI * 2);
  ctx.lineWidth = ry * 0.045;
  ctx.strokeStyle = 'rgba(243, 244, 246, 0.85)';
  ctx.stroke();

  // Clean italic emblem mark
  ctx.fillStyle = '#F9FAFB';
  ctx.font = fontSpec('display', Math.round(ry * 0.88), 800, 'italic');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ford', cx, cy + ry * 0.04);
  ctx.restore();
}

/**
 * Draws an external SVG/PNG logo from assets/logos/ if loaded, else falls back to a crisp vector emblem.
 */
function drawBrandLogo(brandId, cx, cy, maxW, maxH) {
  const id = String(brandId || '').trim().toLowerCase();
  const img = loadedLogos.get(id);

  if (img) {
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    return;
  }

  // Vector fallback emblems when assets/logos/<brand>.svg|png is not provided yet
  if (id === 'bmw') {
    drawBmwVectorEmblem(cx, cy, Math.min(maxW, maxH) * 0.48);
  } else if (id === 'toyota') {
    drawToyotaVectorEmblem(cx, cy, maxW * 0.44, maxH * 0.34);
  } else if (id === 'ford') {
    drawFordVectorEmblem(cx, cy, maxW * 0.46, maxH * 0.31);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(maxW, maxH) * 0.42, 0, Math.PI * 2);
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }
}

// ============================================================================
// UNIVERSAL VECTOR ICONS (Zero-Text Iconography)
// ============================================================================

/**
 * Minimalist car silhouette + glowing crimson warning triangle badge.
 */
function drawCarAlertIcon(cx, cy, scale = 1, pulse = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Subtle crimson halo behind icon
  const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 130);
  halo.addColorStop(0, `rgba(239, 68, 68, ${0.18 + pulse * 0.08})`);
  halo.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 130, 0, Math.PI * 2);
  ctx.fill();

  // Sleek front-profile car silhouette
  ctx.strokeStyle = COLORS.text;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cabin + roof
  ctx.beginPath();
  ctx.moveTo(-58, 2);
  ctx.lineTo(-42, -32);
  ctx.quadraticCurveTo(-36, -42, -20, -42);
  ctx.lineTo(20, -42);
  ctx.quadraticCurveTo(36, -42, 42, -32);
  ctx.lineTo(58, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower body chassis
  drawRoundedRect(-72, 2, 144, 42, 12);
  ctx.fillStyle = '#181B22';
  ctx.fill();
  ctx.stroke();

  // Headlights
  ctx.fillStyle = COLORS.amber;
  drawRoundedRect(-60, 14, 22, 12, 4);
  ctx.fill();
  drawRoundedRect(38, 14, 22, 12, 4);
  ctx.fill();

  // Grille lines
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-24, 20);
  ctx.lineTo(24, 20);
  ctx.stroke();

  // Wheels
  ctx.fillStyle = '#0B0C0E';
  ctx.strokeStyle = COLORS.text;
  ctx.lineWidth = 4;
  drawRoundedRect(-60, 44, 24, 16, 5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(36, 44, 24, 16, 5);
  ctx.fill();
  ctx.stroke();

  // Red warning triangle badge overlapping top-right of car
  ctx.save();
  ctx.translate(64, -34);
  ctx.shadowColor = `rgba(239, 68, 68, ${0.55 + pulse * 0.35})`;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(36, 26);
  ctx.lineTo(-36, 26);
  ctx.closePath();
  ctx.fillStyle = COLORS.danger;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FCA5A5';
  ctx.stroke();

  // Exclamation mark
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(-3.5, -13, 7, 21, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 16, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Universal Flame / Fire Risk vector icon.
 */
function drawFlameIcon(cx, cy, size = 120, pulse = 0) {
  const s = size / 120;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  // Pulsing circular halo
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(239, 68, 68, ${0.12 + pulse * 0.06})`;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = `rgba(239, 68, 68, ${0.42 + pulse * 0.25})`;
  ctx.stroke();

  // Outer flame
  ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
  ctx.shadowBlur = 24 + pulse * 10;
  const flameGrad = ctx.createLinearGradient(0, -64, 0, 56);
  flameGrad.addColorStop(0, '#FFAA00');
  flameGrad.addColorStop(0.45, '#F97316');
  flameGrad.addColorStop(1, '#EF4444');
  ctx.fillStyle = flameGrad;

  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(28, -32, 48, -6, 44, 24);
  ctx.bezierCurveTo(40, 48, 22, 60, 0, 60);
  ctx.bezierCurveTo(-24, 60, -44, 46, -44, 20);
  ctx.bezierCurveTo(-44, -2, -28, -20, -18, -34);
  ctx.bezierCurveTo(-16, -18, -8, -12, -4, -22);
  ctx.bezierCurveTo(-2, -38, -6, -50, 0, -62);
  ctx.closePath();
  ctx.fill();

  // Bright inner core flame
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(2, -10);
  ctx.bezierCurveTo(18, 8, 22, 26, 16, 40);
  ctx.bezierCurveTo(10, 50, -10, 50, -16, 38);
  ctx.bezierCurveTo(-22, 24, -12, 8, 2, -10);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Universal Check Engine (MIL) automotive warning vector icon.
 */
function drawCheckEngineIcon(cx, cy, size = 120, pulse = 0) {
  const s = size / 120;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  // Pulsing amber circular halo
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 170, 0, ${0.11 + pulse * 0.06})`;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = `rgba(255, 170, 0, ${0.42 + pulse * 0.25})`;
  ctx.stroke();

  ctx.strokeStyle = COLORS.amber;
  ctx.fillStyle = 'rgba(255, 170, 0, 0.16)';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255, 170, 0, 0.50)';
  ctx.shadowBlur = 20 + pulse * 8;

  // Classic ISO 7000 Check Engine block outline
  ctx.beginPath();
  ctx.moveTo(-34, -26);
  ctx.lineTo(22, -26);
  ctx.lineTo(30, -14);
  ctx.lineTo(44, -14);
  ctx.lineTo(44, -26);
  ctx.lineTo(54, -26);
  ctx.lineTo(54, 26);
  ctx.lineTo(44, 26);
  ctx.lineTo(44, 14);
  ctx.lineTo(32, 14);
  ctx.lineTo(24, 34);
  ctx.lineTo(-24, 34);
  ctx.lineTo(-34, 18);
  ctx.lineTo(-42, 18);
  ctx.lineTo(-42, -16);
  ctx.lineTo(-34, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top oil filler cap T-stem
  ctx.beginPath();
  ctx.moveTo(-6, -26);
  ctx.lineTo(-6, -40);
  ctx.moveTo(-24, -40);
  ctx.lineTo(12, -40);
  // Left radiator/fan T-stem
  ctx.moveTo(-42, 0);
  ctx.lineTo(-56, 0);
  ctx.moveTo(-56, -20);
  ctx.lineTo(-56, 20);
  ctx.stroke();

  // Subtle lightning/fault bolt inside engine block
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.lineTo(-10, 4);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 22);
  ctx.lineTo(12, 0);
  ctx.lineTo(2, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Universal Red Warning Exclamation Triangle vector icon.
 */
function drawWarningTriangleIcon(cx, cy, size = 120, pulse = 0, withHalo = true) {
  const s = size / 120;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  if (withHalo) {
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(239, 68, 68, ${0.12 + pulse * 0.06})`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.42 + pulse * 0.25})`;
    ctx.stroke();
  }

  ctx.shadowColor = `rgba(239, 68, 68, ${0.50 + pulse * 0.35})`;
  ctx.shadowBlur = 24 + pulse * 10;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(60, 46);
  ctx.lineTo(-60, 46);
  ctx.closePath();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
  ctx.fill();
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.danger;
  ctx.stroke();

  // Crisp white exclamation mark
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(-5, -20, 10, 36, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 29, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Universal Crossed-Out Garage + Car vector symbol (No Parking Inside / Park Outside).
 */
function drawCrossedOutGarageIcon(cx, cy, scale = 1, slashProgress = 1, pulse = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Garage house/roof structure
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Pitched roof
  ctx.beginPath();
  ctx.moveTo(-148, -32);
  ctx.lineTo(0, -118);
  ctx.lineTo(148, -32);
  ctx.stroke();

  // Side walls + garage opening
  ctx.beginPath();
  ctx.moveTo(-124, -44);
  ctx.lineTo(-124, 92);
  ctx.lineTo(-96, 92);
  ctx.lineTo(-96, -16);
  ctx.lineTo(96, -16);
  ctx.lineTo(96, 92);
  ctx.lineTo(124, 92);
  ctx.lineTo(124, -44);
  ctx.stroke();

  // Ground line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-165, 92);
  ctx.lineTo(165, 92);
  ctx.stroke();

  // Minimalist car inside garage
  ctx.save();
  ctx.translate(0, 38);
  ctx.strokeStyle = '#D1D5DB';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 5;

  // Car roof
  ctx.beginPath();
  ctx.moveTo(-54, 0);
  ctx.lineTo(-38, -30);
  ctx.lineTo(38, -30);
  ctx.lineTo(54, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Car body
  drawRoundedRect(-66, 0, 132, 34, 10);
  ctx.fillStyle = '#181B22';
  ctx.fill();
  ctx.stroke();

  // Headlights
  ctx.fillStyle = COLORS.amber;
  drawRoundedRect(-54, 10, 18, 10, 3);
  ctx.fill();
  drawRoundedRect(36, 10, 18, 10, 3);
  ctx.fill();

  // Tires
  ctx.fillStyle = '#0B0C0E';
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 4;
  drawRoundedRect(-54, 34, 22, 14, 4);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(32, 34, 22, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Bold animated crimson prohibition circle + diagonal slash (⊘)
  if (slashProgress > 0.01) {
    const circleP = easeOutCubic(clamp01(slashProgress * 1.4));
    const slashP = easeOutCubic(clamp01((slashProgress - 0.35) / 0.65));
    const R = 178;

    ctx.save();
    ctx.shadowColor = `rgba(239, 68, 68, ${0.55 + pulse * 0.35})`;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';

    // Animated ring
    ctx.beginPath();
    ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * circleP);
    ctx.stroke();

    // Animated diagonal prohibition slash
    if (slashP > 0.01) {
      const x1 = -R * 0.707;
      const y1 = -R * 0.707;
      const x2 = lerp(x1, R * 0.707, slashP);
      const y2 = lerp(y1, R * 0.707, slashP);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// TEMPLATES
// ============================================================================

const DANGLING_END_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by',
  'my', 'your', 'our', 'his', 'her', 'their', 'its', 'into', 'onto', 'about', 'around',
  'right', 'just', 'still', 'very', 'really', 'nearly', 'almost', 'quite', 'also', 'then', 'next',
  'that', 'this', 'which', 'who', 'is', 'are', 'was', 'were', 'be', 'as', 'so',
  'bir', 'bu', 'şu', 'o', 'çok', 'daha', 'en', 'bile', 'gibi', 'için', 'ile', 've', 'veya', 'ama', 'fakat', 'de', 'da', 'ki', 'kadar',
]);

const STORY_CORPORATE_BADGES = new Set([
  'KEY TAKEAWAY', 'ÖZET NOT', 'KEY EXCERPT', 'ÖNE ÇIKAN', 'ANALİZ', 'ANALYSIS',
  'YANLIŞ VARSAYIM', 'ZAMAN FARKI', 'DERİN GERÇEK', 'BAKIŞ AÇISI', 'RİSKLİ', 'RISKY',
  'DECISION POINT', 'KARAR ANI', 'EDITORIAL NOTE', 'DATA BREAKDOWN', 'REPORT', 'RAPOR', 'LOG',
]);

function isStoryToneProps(props = {}) {
  const raw = String(props?.tone || props?._tone || _activeTone || '').trim().toLowerCase();
  return raw === 'story';
}

function isCorporateBadgeForStory(text = '') {
  const clean = cleanDisplayText(text).toLocaleUpperCase('tr-TR');
  if (!clean) return false;
  return STORY_CORPORATE_BADGES.has(clean) || STORY_CORPORATE_BADGES.has(clean.toUpperCase());
}

function isTurkishProps(props = {}) {
  const explicit = String(props?.lang || props?._lang || '').trim().toLowerCase();
  if (explicit === 'tr') return true;
  if (explicit === 'en') return false;
  const sample = `${props.title || ''} ${props.headline || ''} ${props.text || ''} ${props.quote || ''} ${props.claim || ''} ${props.question || ''} ${props.highlightQuote || ''}`;
  return /[çğıöşüÇĞİÖŞÜ]/.test(sample);
}

const TR_BADGE_MAP = {
  TOTAL: 'TOPLAM',
  SOURCE: 'KAYNAK',
  'KEY POINT': 'ANA NOKTA',
  'KEY TAKEAWAY': 'KRİTİK NOKTA',
  'KEY EXCERPT': 'ÖNE ÇIKAN',
  'KEY METRICS': 'TEMEL VERİLER',
  'KEY INSIGHT': 'ANA FİKİR',
  'DECISION POINT': 'KARAR ANI',
  CHOSEN: 'SEÇİLEN',
  RISKY: 'RİSKLİ',
  'DEAD END': 'ÇIKMAZ',
  VERIFIED: 'DOĞRULANDI',
  UNVERIFIED: 'DOĞRULANMADI',
  FALSE: 'YANLIŞ',
  PARTIAL: 'KISMİ',
  HOLDS: 'DOĞRU',
  SHAKY: 'ZAYIF',
  MISSING: 'EKSİK',
  BEFORE: 'ÖNCE',
  AFTER: 'SONRA',
  'BEFORE / AFTER': 'ÖNCE / SONRA',
  'BEFORE · BASELINE': 'ÖNCE · BAŞLANGIÇ',
  'AFTER · TRANSFORMATION': 'SONRA · DÖNÜŞÜM',
  'THE CORE': 'ÇEKİRDEK',
  CORE: 'ÇEKİRDEK',
  'THE REAL CORE': 'ASIL ÇEKİRDEK',
  'LAYER 01': 'KATMAN 01',
  'LAYER 02': 'KATMAN 02',
  'LAYER 03': 'KATMAN 03',
  'LAYER 04': 'KATMAN 04',
  COMPARISON: 'KARŞILAŞTIRMA',
  'OPTION A': 'SEÇENEK A',
  'OPTION B': 'SEÇENEK B',
  OPTION: 'SEÇENEK',
  'OLD WAY': 'ESKİ YÖNTEM',
  'NEW WAY': 'YENİ YÖNTEM',
  CAUSE: 'NEDEN',
  TWIST: 'KIRILMA',
  EFFECT: 'SONUÇ',
  'CLAIM AUTOPSY': 'İDDİA OTOPSİSİ',
  'BENEATH THE SURFACE': 'YÜZEYİN ALTINDA',
  'EDITORIAL NOTE': 'NOT',
  'DATA COMPARISON': 'VERİ KIYASI',
  'DATA BREAKDOWN': 'VERİ ANALİZİ',
  'DATA FLOW': 'VERİ AKIŞI',
  CONTRAST: 'KARŞILAŞTIRMA',
  'REALITY CHECK': 'GERÇEK TABLO',
  'REALITY': 'GERÇEK TABLO',
  FORENSIC: 'TEKNİK ANALİZ',
  'FORENSIC NOTE': 'TEKNİK ANALİZ',
  'DOCUMENT EXCERPT': 'BELGE KESİTİ',
  'INTERNAL RECORD': 'KAYIT KESİTİ',
  'SMS NOTIFICATION': 'SMS BİLDİRİMİ',
  'SMS MESSAGE': 'SMS BİLDİRİMİ',
  'MESSAGE': 'MESAJ',
  'EMAIL': 'E-POSTA',
  'REPORT': 'RAPOR',
  'SYSTEM LOG': 'SİSTEM KAYDI',
  'TERMS OF SERVICE': 'SÖZLEŞME',
  'EVIDENCE': 'KANIT',
  'EVIDENCE BOARD': 'KANIT PANOSU',
  'SYSTEM MAP': 'SİSTEM AKIŞI',
  'FEEDBACK LOOP': 'DÖNGÜ',
  'TRANSFORMATION': 'DÖNÜŞÜM',
  'DOMINO EFFECT': 'ZİNCİRLEME ETKİ',
  'THE RULES': 'KURALLAR',
  'THE PLAN': 'PLAN',
  'THE GOAL': 'HEDEF',
  'PROGRESS': 'İLERLEME',
  'TARGET PROGRESS': 'HEDEF İLERLEME',
  'FUND PROGRESS': 'HEDEF İLERLEME',
  'STARTING AT ZERO': 'SIFIRDAN BAŞLIYOR',
  AVOID: 'RİSKLİ',
  'PSYCHOLOGY': 'PSİKOLOJİ',
  'PROTECTION': 'KORUNMA',
  'SCALE': 'ÖLÇEK',
  'TIMELINE': 'ZAMAN ÇİZELGESİ',
  WORKFLOW: 'AKIŞ',
  TREND: 'EĞİLİM',
  'RISK LEVEL': 'RİSK SEVİYESİ',
  FOCUS: 'ODAK',
  GOAL: 'HEDEF',
  ALERT: 'UYARI',
  NOTE: 'NOT',
  OUTRO: 'SONUÇ',
  COUNT: 'SAYI',
  METRIC: 'VERİ',
  AMOUNT: 'TUTAR',
  RATE: 'ORAN',
  TARGET: 'HEDEF',
  CURRENT: 'MEVCUT',
  'VS': 'KARŞILAŞTIRMA',
  'MYTH': 'EFSANE',
  'FACT': 'GERÇEK',
  'STEP': 'ADIM',
  'SUMMARY': 'KRİTİK NOKTA',
  'INSIGHT': 'PERDE ARKASI',
  'ANALYSIS': 'TEKNİK DETAY',
};

function localizeLabel(text, props = {}) {
  const clean = cleanDisplayText(text);
  if (!clean) return '';
  if (!isTurkishProps(props)) return clean;
  const key = clean.toUpperCase();
  return TR_BADGE_MAP[key] || clean;
}

function cleanDisplayText(text) {
  return String(text || '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:…])/g, '$1')
    .replace(/([(\[“‘])\s+/g, '$1')
    .replace(/\s+([)\]”’])/g, '$1')
    .trim();
}

/**
 * Splits normalized display text strictly on whitespace while keeping closing punctuation glued
 * to the preceding word token and opening quotes/parens glued to the following word token.
 */
function splitDisplayTokens(text) {
  const clean = cleanDisplayText(text);
  if (!clean) return [];
  const raw = clean.split(/\s+/).filter(Boolean);
  const tokens = [];
  for (const tok of raw) {
    if (/^[.,!?;:…)\]"'”’]+$/.test(tok) && tokens.length > 0) {
      tokens[tokens.length - 1] += tok;
    } else if (tokens.length > 0 && /^[(\[“‘]+$/.test(tokens[tokens.length - 1])) {
      tokens[tokens.length - 1] += tok;
    } else {
      tokens.push(tok);
    }
  }
  return tokens;
}

function getFontSizeFromCtx(ctx2d) {
  const m = String(ctx2d?.font || '').match(/(\d+(?:\.\d+)?)px/);
  return m ? Number(m[1]) : 48;
}

/**
 * Clean typography measurement & drawing helpers (V3.4 — Zero negative kerning hacks!).
 * Preserves cleanDisplayText, splitDisplayTokens, and coreWord-only highlight bounds
 * while letting Newsreader / IBM Plex Sans / IBM Plex Mono render with their natural glyph metrics.
 */
function measureEditorialLine(ctx2d, line) {
  const clean = cleanDisplayText(line);
  if (!clean) return 0;
  return ctx2d.measureText(clean).width;
}

function measureEditorialSubstringX(ctx2d, line, charIndex) {
  const clean = cleanDisplayText(line);
  const idx = Math.max(0, Math.min(charIndex, clean.length));
  return ctx2d.measureText(clean.slice(0, idx)).width;
}

/**
 * Draws a cleaned editorial line cleanly with natural font kerning (zero artificial negative shift).
 */
function drawEditorialLine(ctx2d, line, x, y, align = null) {
  const clean = cleanDisplayText(line);
  if (!clean) return 0;
  const effAlign = align || ctx2d.textAlign || 'left';
  const totalWidth = ctx2d.measureText(clean).width;
  const prevAlign = ctx2d.textAlign;
  ctx2d.textAlign = effAlign;
  ctx2d.fillText(clean, x, y);
  ctx2d.textAlign = prevAlign;
  return totalWidth;
}

const TR_WORD_CHAR_RX = /[a-zA-ZçğıöşüÇĞİÖŞÜ0-9]/;
const COMPOUND_JOINER_RX = /[\/.%-]/;

function isCompoundInternalJoiner(str, idx) {
  if (idx < 0 || idx >= str.length) return false;
  const ch = str[idx];
  if (ch === '/' || ch === '%') return true;
  if ((ch === '.' || ch === '-') && idx > 0 && idx + 1 < str.length) {
    return TR_WORD_CHAR_RX.test(str[idx - 1]) && TR_WORD_CHAR_RX.test(str[idx + 1]);
  }
  return false;
}

function isTokenCharAt(str, idx) {
  if (idx < 0 || idx >= str.length) return false;
  return TR_WORD_CHAR_RX.test(str[idx]) || isCompoundInternalJoiner(str, idx);
}

/**
 * V3.9 Deterministic Progressive Line Focus helper:
 * Synchronizes multi-line / multi-item reveals to scene `words` timestamps (or equal slices)
 * so active line = 1.0, passed = 0.42, upcoming = 0.14 (NEVER dumps all lines opaque on frame 0!).
 */
function computeProgressiveLineAlpha(lineIdx, totalLines, tSec, durSec, words = []) {
  const n = Math.max(1, Number(totalLines) || 1);
  if (n <= 1) return { alpha: 1.0, state: 'active', isActive: true, revealP: 1.0 };
  const safeDur = Math.max(0.6, Number(durSec) || 4.0);
  const safeT = Math.max(0, Number(tSec) || 0);

  let activeIdx = 0;
  let segStart = 0;
  let segEnd = safeDur;
  const validWords = Array.isArray(words)
    ? words.map((w) => Number(w?.t)).filter((v) => Number.isFinite(v) && v >= 0 && v <= safeDur)
    : [];

  if (validWords.length >= n) {
    const boundaries = [];
    for (let i = 0; i < n; i++) {
      const wi = Math.min(validWords.length - 1, Math.floor((i / n) * validWords.length));
      boundaries.push(i === 0 ? Math.min(0.08, validWords[0]) : validWords[wi]);
    }
    for (let i = n - 1; i >= 0; i--) {
      if (safeT >= boundaries[i] - 0.06) {
        activeIdx = i;
        segStart = boundaries[i];
        segEnd = i + 1 < n ? boundaries[i + 1] : safeDur;
        break;
      }
    }
  } else {
    const spanStart = safeDur * 0.04;
    const spanEnd = safeDur * 0.86;
    const step = (spanEnd - spanStart) / n;
    activeIdx = Math.max(0, Math.min(n - 1, Math.floor((safeT - spanStart) / Math.max(0.15, step))));
    segStart = spanStart + lineIdx * step;
    segEnd = segStart + step;
  }

  if (lineIdx < activeIdx) {
    return { alpha: 0.42, state: 'past', isActive: false, revealP: 1.0 };
  }
  if (lineIdx === activeIdx) {
    const fadeIn = easeOutCubic(clamp01((safeT - (segStart - 0.06)) / 0.24));
    return { alpha: Math.max(0.82, fadeIn), state: 'active', isActive: true, revealP: fadeIn };
  }
  return { alpha: 0.14, state: 'upcoming', isActive: false, revealP: 0 };
}

function toTrLowerCharAligned(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === 'İ') out += 'i';
    else if (ch === 'I') out += 'ı';
    else out += ch.toLocaleLowerCase('tr-TR')[0] || ch.toLowerCase();
  }
  return out;
}

/**
 * Finds an EXACT CONTIGUOUS phrase inside `text` enforcing Turkish letter/digit word boundaries
 * on both ends AND preserving compound tokens like "7/24", "38.500", "%100", "3D-Secure" as one unit!
 */
function findExactWordBoundedRange(text, highlightPhrase) {
  const cleanLine = cleanDisplayText(text);
  const cleanTarget = cleanDisplayText(highlightPhrase).replace(/^[.,!?;:…"'“‘(\[]+|[.,!?;:…"'”’)\]]+$/g, '');
  if (!cleanLine || !cleanTarget) return null;

  const hay = toTrLowerCharAligned(cleanLine);
  const needle = toTrLowerCharAligned(cleanTarget);
  if (!needle) return null;

  let searchFrom = 0;
  while (searchFrom <= hay.length - needle.length) {
    const pos = hay.indexOf(needle, searchFrom);
    if (pos < 0) break;
    const end = pos + needle.length;
    const prevOk = pos === 0 || !TR_WORD_CHAR_RX.test(cleanLine[pos - 1]);
    const nextOk = end >= cleanLine.length || !TR_WORD_CHAR_RX.test(cleanLine[end]);
    if (prevOk && nextOk) {
      let startPos = pos;
      let endPos = end;
      // V3.9 Compound Token Guard: if needle sits inside "7/24", "%100", "38.500", expand to full token!
      while (startPos > 0 && isTokenCharAt(cleanLine, startPos - 1)) startPos--;
      while (endPos < cleanLine.length && isTokenCharAt(cleanLine, endPos)) endPos++;
      while (endPos > startPos && /[.,!?;:…"'”’)\]]/.test(cleanLine[endPos - 1])) endPos--;
      while (startPos < endPos && /["'“‘(\[]/.test(cleanLine[startPos])) startPos++;
      if (endPos > startPos) {
        return { startPos, endPos, cleanLine };
      }
    }
    searchFrom = pos + 1;
  }
  return null;
}

/**
 * Locates highlightPhrase inside a single display line with STRICT Turkish word boundaries
 * (NEVER matches "bir" inside "birine"), returning { startPos, endPos, xOffset, width }.
 */
function findHighlightSpanInLine(ctx2d, line, highlightPhrase) {
  const match = findExactWordBoundedRange(line, highlightPhrase);
  if (!match) return null;
  const { startPos, endPos, cleanLine } = match;
  const xStart = measureEditorialSubstringX(ctx2d, cleanLine, startPos);
  const xEnd = measureEditorialSubstringX(ctx2d, cleanLine, endPos);
  return {
    startPos,
    endPos,
    xOffset: xStart,
    width: Math.max(12, xEnd - xStart),
  };
}

/**
 * Projects a single exact contiguous word-bounded highlight match across wrapped lines
 * so multi-line phrases highlight ONLY their real contiguous character range without
 * ever hunting for disconnected sub-words inside unrelated tokens.
 */
function findContiguousHighlightSpans(ctx2d, lines, highlightPhrase) {
  if (!Array.isArray(lines) || lines.length === 0 || !highlightPhrase) return [];
  const cleanedLines = lines.map((l) => cleanDisplayText(l));
  const offsets = [];
  let cursor = 0;
  for (let i = 0; i < cleanedLines.length; i++) {
    const start = cursor;
    const end = start + cleanedLines[i].length;
    offsets.push({ lineIdx: i, start, end, text: cleanedLines[i] });
    cursor = end + 1; // single space separator
  }
  const fullText = cleanedLines.join(' ');
  const match = findExactWordBoundedRange(fullText, highlightPhrase);
  if (!match) return [];

  const spans = [];
  for (const seg of offsets) {
    const overlapStart = Math.max(seg.start, match.startPos);
    const overlapEnd = Math.min(seg.end, match.endPos);
    if (overlapEnd <= overlapStart) continue;
    let localStart = overlapStart - seg.start;
    let localEnd = overlapEnd - seg.start;
    while (localStart < localEnd && /\s/.test(seg.text[localStart])) localStart++;
    while (localEnd > localStart && /[\s.,!?;:…"'”’)\]]/.test(seg.text[localEnd - 1])) localEnd--;
    while (localStart < localEnd && /["'“‘(\[]/.test(seg.text[localStart])) localStart++;
    if (localEnd <= localStart) continue;
    const xStart = measureEditorialSubstringX(ctx2d, seg.text, localStart);
    const xEnd = measureEditorialSubstringX(ctx2d, seg.text, localEnd);
    spans.push({
      lineIdx: seg.lineIdx,
      startPos: localStart,
      endPos: localEnd,
      sliceText: seg.text.slice(localStart, localEnd),
      xOffset: xStart,
      width: Math.max(12, xEnd - xStart),
    });
  }
  return spans;
}

/**
 * Editorial Signature Highlight helper (Newsreader Upright + Newsreader Italic for the highlighted core word):
 * Computes exact widths with italic font applied to the highlighted phrase so highlighter/underline and
 * trailing punctuation align to the sub-pixel with ZERO gap and ZERO overlap.
 */
function measureItalicHighlightRun(ctx2d, line, highlightPhrase, baseFont, italicFont) {
  const clean = cleanDisplayText(line);
  ctx2d.font = baseFont;
  if (!clean) return { clean: '', totalWidth: 0, matched: false };
  const span = highlightPhrase ? findHighlightSpanInLine(ctx2d, clean, highlightPhrase) : null;
  if (!span) {
    return { clean, totalWidth: ctx2d.measureText(clean).width, matched: false };
  }
  const before = clean.slice(0, span.startPos);
  const target = clean.slice(span.startPos, span.endPos);
  const after = clean.slice(span.endPos);
  ctx2d.font = baseFont;
  const beforeW = before ? ctx2d.measureText(before).width : 0;
  const afterW = after ? ctx2d.measureText(after).width : 0;
  ctx2d.font = italicFont;
  const targetW = target ? ctx2d.measureText(target).width : 0;
  ctx2d.font = baseFont;
  return {
    clean,
    matched: true,
    before,
    target,
    after,
    beforeW,
    targetW,
    afterW,
    totalWidth: beforeW + targetW + afterW,
    span,
  };
}

function drawItalicHighlightRun(ctx2d, run, x, y, align, baseFont, italicFont, highlightTextColor = null) {
  if (!run || !run.clean) return 0;
  const prevAlign = ctx2d.textAlign;
  const prevFont = ctx2d.font;
  const prevFill = ctx2d.fillStyle;
  const effAlign = align || prevAlign || 'left';
  if (!run.matched) {
    ctx2d.font = baseFont;
    ctx2d.textAlign = effAlign;
    ctx2d.fillText(run.clean, x, y);
    ctx2d.textAlign = prevAlign;
    ctx2d.font = prevFont;
    return run.totalWidth;
  }
  let startX = x;
  if (effAlign === 'center') startX = x - run.totalWidth / 2;
  else if (effAlign === 'right') startX = x - run.totalWidth;
  ctx2d.textAlign = 'left';
  if (run.before) {
    ctx2d.font = baseFont;
    ctx2d.fillStyle = prevFill;
    ctx2d.fillText(run.before, startX, y);
  }
  if (run.target) {
    ctx2d.font = italicFont;
    if (highlightTextColor) ctx2d.fillStyle = highlightTextColor;
    ctx2d.fillText(run.target, startX + run.beforeW, y);
  }
  if (run.after) {
    ctx2d.font = baseFont;
    ctx2d.fillStyle = prevFill;
    ctx2d.fillText(run.after, startX + run.beforeW + run.targetW, y);
  }
  ctx2d.fillStyle = prevFill;
  ctx2d.textAlign = prevAlign;
  ctx2d.font = prevFont;
  return run.totalWidth;
}

function clipTextAtWord(text, maxChars = 64) {
  const clean = cleanDisplayText(text);
  if (!clean) return clean;
  const words = splitDisplayTokens(clean);
  const kept = [];
  let len = 0;
  for (const w of words) {
    const add = kept.length === 0 ? w.length : w.length + 1;
    if (len + add > maxChars && kept.length > 0) break;
    kept.push(w);
    len += add;
  }
  const wasTrimmed = kept.length < words.length;
  const endsWithSentencePunct = /[.!?…]["'”’)\]]*$/.test(kept[kept.length - 1] || '');
  if (wasTrimmed || !endsWithSentencePunct) {
    let stripped = 0;
    while (
      kept.length > 2 &&
      stripped < 4 &&
      DANGLING_END_WORDS.has(kept[kept.length - 1].toLocaleLowerCase('tr-TR').replace(/[.,!?;:…\-–—"'”’)\]]+$/g, ''))
    ) {
      kept.pop();
      stripped++;
    }
  }
  return cleanDisplayText(kept.join(' ').replace(/[,;:\-–—]+$/g, ''));
}

/**
 * Helper: wraps text strictly at word boundaries (never mid-word, punctuation stays attached to preceding word).
 */
function wrapTextLines(text, maxWidth) {
  const words = splitDisplayTokens(text);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const tok = words[i];
    const next = `${current} ${tok}`;
    if (measureEditorialLine(ctx, next) <= maxWidth) {
      current = next;
    } else {
      lines.push(cleanDisplayText(current));
      current = tok;
    }
  }
  lines.push(cleanDisplayText(current));
  return lines;
}

const FOOTER_VISUAL_MODES = ['voice_wave', 'emblem_divider', 'micro_sketch', 'beat_dots'];
const MICRO_SKETCH_KINDS = [
  'journey',
  'ripple',
  'time',
  'orbit',
  'cups_steam',
  'bridge_thread',
  'umbrella_rain',
  'house_warm',
  'roots_sprout',
  'magnifier',
  'coins_flow',
  'hourglass',
];
window.__V2_MICRO_SKETCHES__ = MICRO_SKETCH_KINDS;

const STORY_ONLY_MICRO_SKETCHES = new Set(['cups_steam', 'umbrella_rain', 'house_warm', 'roots_sprout', 'bridge_thread']);
const DOC_SAFE_MICRO_SKETCHES = ['ripple', 'orbit', 'magnifier', 'hourglass', 'journey'];

function resolveFooterVisualMode(props = {}) {
  const raw = String(props?.footerVisual || 'auto').trim().toLowerCase();
  if (raw === 'none') return 'none';
  if (FOOTER_VISUAL_MODES.includes(raw)) return raw;
  const idx = Number.isInteger(Number(props?._sceneIndex)) ? Math.abs(Number(props._sceneIndex)) : _activeSceneSeed;
  return FOOTER_VISUAL_MODES[idx % FOOTER_VISUAL_MODES.length];
}

/**
 * Universal animated lower-third filler for text-centric cards
 * (kinetic_beat, quote_card, headline_card, callout_zoom).
 * - Purely deterministic function of (t, seed, _sceneWords).
 * - Strict collision guard: auto-scales or skips when vertical space below contentBottomY < 150px.
 * - ProRes 4444 alpha safe: watermark is skipped in transparent/chroma modes.
 */
function drawCardFooter(ctx2d, roughCanvas, opts = {}) {
  // V4.1 Clean Canvas: bottom footer / caption overlays are OFF by default (keeps bottom clear for YouTube captions)
  if (opts?.props?.showInfographicCaption !== true) return;
  const {
    props = {},
    th = THEMES.dark_slate,
    currentMs = 0,
    durationMs = 4000,
    contentBottomY = 700,
    zoneLeft = 220,
    zoneRight = WIDTH - 220,
    zoneBottom = HEIGHT - 58,
    insideCard = false,
  } = opts;

  const mode = resolveFooterVisualMode(props);
  if (mode === 'none') return;

  const availH = zoneBottom - contentBottomY;
  if (availH < 84) return;

  const compactScale = availH < 150 ? Math.max(0.62, availH / 150) : 1.0;
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isChroma = Boolean(props.chromaGreen || props.backgroundMode === 'chroma_green');
  const isTransparent = !isChroma && Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const cx = (zoneLeft + zoneRight) / 2;
  const cy = contentBottomY + availH * 0.54;
  const availW = Math.max(260, zoneRight - zoneLeft);
  const intro = enterBlock(tSec, 0.22, 0.44, 14);
  if (intro.alpha <= 0.01) return;

  const inkMuted = insideCard
    ? 'rgba(20, 21, 24, 0.28)'
    : th.isLight
      ? 'rgba(20, 21, 24, 0.26)'
      : 'rgba(242, 239, 233, 0.24)';
  const inkAccent = insideCard ? '#C47D12' : th.accent;
  const words = Array.isArray(props._sceneWords) ? props._sceneWords : [];

  ctx2d.save();
  ctx2d.globalAlpha *= intro.alpha;

  if (mode === 'beat_dots' && !isTransparent && !isChroma && !insideCard) {
    const wmIcon = sanitizeIconName(props.icon || 'feather', 'feather');
    const wmDriftY = Math.sin(tSec * 0.7 + (_activeSceneSeed % 17)) * 8;
    const wmSize = 230;
    ctx2d.save();
    ctx2d.globalAlpha = 0.045 * intro.alpha;
    drawIcon(ctx2d, wmIcon, WIDTH - 320, HEIGHT - 280 + wmDriftY, wmSize, th.isLight ? '#181A1F' : '#F2EFE9', 1.4);
    ctx2d.restore();
  }

  ctx2d.translate(cx, cy + intro.y * 0.5);
  ctx2d.scale(compactScale, compactScale);

  if (mode === 'voice_wave') {
    const barCount = 26;
    const waveW = Math.min(540, availW * 0.72);
    const step = waveW / (barCount - 1);
    const startX = -waveW / 2;

    let speechEnergy = 0.62 + 0.26 * Math.sin(tSec * 2.6 + (_activeSceneSeed % 11));
    if (words.length > 0) {
      let minDist = Infinity;
      for (let i = 0; i < words.length; i++) {
        const wt = Number(words[i]?.t);
        if (!Number.isFinite(wt)) continue;
        const d = Math.abs(tSec - wt);
        if (d < minDist) minDist = d;
      }
      speechEnergy = minDist < 0.24 ? 1.0 : lerp(1.0, 0.26, clamp01((minDist - 0.24) / 0.42));
    }

    for (let i = 0; i < barCount; i++) {
      const norm = i / (barCount - 1);
      const env = Math.sin(norm * Math.PI);
      const wave =
        0.5 +
        0.35 * Math.sin(tSec * 5.2 + i * 0.65 + (_activeSceneSeed % 7)) +
        0.15 * Math.cos(tSec * 8.1 - i * 1.1);
      const h = Math.max(6, (8 + 44 * env * wave) * speechEnergy);
      const bx = startX + i * step;
      const isCenter = Math.abs(norm - 0.5) < 0.22;
      ctx2d.fillStyle = isCenter ? inkAccent : inkMuted;
      ctx2d.globalAlpha = intro.alpha * (isCenter ? 0.85 : 0.58);
      drawRoundedRect(bx - 2.5, -h / 2, 5, h, 3);
      ctx2d.fill();
    }
  } else if (mode === 'emblem_divider') {
    const halfSpan = Math.min(300, availW * 0.36);
    const gap = 46;
    const drawP = drawStroke(tSec, 0.24, 0.52);
    if (roughCanvas && drawP > 0.01) {
      const leftL = roughCanvas.generator.line(-gap, 0, -halfSpan, 0, {
        stroke: inkMuted,
        strokeWidth: 2.2,
        roughness: 1.05,
        seed: _activeSceneSeed + 3101,
      });
      const rightL = roughCanvas.generator.line(gap, 0, halfSpan, 0, {
        stroke: inkMuted,
        strokeWidth: 2.2,
        roughness: 1.05,
        seed: _activeSceneSeed + 3107,
      });
      drawOnDrawable(ctx2d, roughCanvas, leftL, drawP, { stroke: inkMuted, strokeWidth: 2.2 });
      drawOnDrawable(ctx2d, roughCanvas, rightL, drawP, { stroke: inkMuted, strokeWidth: 2.2 });
    }
    const pulse = 1.0 + 0.045 * Math.sin(tSec * 2.5 + (_activeSceneSeed % 9));
    const iconName = sanitizeIconName(props.icon || 'feather', 'sparkles');
    ctx2d.save();
    ctx2d.scale(pulse, pulse);
    drawRoundedRect(-28, -28, 56, 56, 16);
    ctx2d.fillStyle = insideCard ? 'rgba(229, 169, 60, 0.14)' : th.badgeFill;
    ctx2d.fill();
    ctx2d.strokeStyle = inkAccent;
    ctx2d.lineWidth = 1.6;
    ctx2d.stroke();
    drawIcon(ctx2d, iconName, -15, -15, 30, inkAccent, 2.1);
    ctx2d.restore();
  } else if (mode === 'micro_sketch') {
    const rawKind = String(props.sketchKind || '').trim().toLowerCase();
    const isStoryCard = isStoryToneProps(props);
    // V3.9 Genre Lock: NEVER draw story/lifestyle micro_sketches (coffee cups, umbrella, house, roots) in documentary/investigative mode!
    let sketchKind = MICRO_SKETCH_KINDS.includes(rawKind)
      ? rawKind
      : isStoryCard
        ? MICRO_SKETCH_KINDS[_activeSceneSeed % MICRO_SKETCH_KINDS.length]
        : DOC_SAFE_MICRO_SKETCHES[_activeSceneSeed % DOC_SAFE_MICRO_SKETCHES.length];
    if (!isStoryCard && STORY_ONLY_MICRO_SKETCHES.has(sketchKind)) {
      sketchKind = DOC_SAFE_MICRO_SKETCHES[_activeSceneSeed % DOC_SAFE_MICRO_SKETCHES.length];
    }
    const drawP = drawStroke(tSec, 0.24, 0.65);

    // V3.6.2: Generous editorial scale — inside wide headline_card paper (2.4x–2.7x => ~140–160px tall),
    // and ~1.35x on quote_card / kinetic_beat / callout_zoom footers without overflowing bottom safe margin.
    const sketchScale = insideCard
      ? Math.max(1.5, Math.min(2.7, (availH * 0.62) / 58))
      : Math.max(1.18, Math.min(1.42, (availH * 0.54) / 56));
    const sw = (w = 2.4) => Math.max(1.15, (w * (insideCard ? 1.12 : 1.05)) / Math.pow(sketchScale, 0.72));

    ctx2d.save();
    ctx2d.scale(sketchScale, sketchScale);

    if (sketchKind === 'ripple') {
      for (let r = 0; r < 3; r++) {
        const phase = (tSec * 0.42 + r / 3) % 1;
        const rad = 14 + phase * 44;
        ctx2d.save();
        ctx2d.globalAlpha = intro.alpha * (1 - phase) * 0.78;
        ctx2d.strokeStyle = r === 0 ? inkAccent : inkMuted;
        ctx2d.lineWidth = sw(2.3);
        ctx2d.beginPath();
        ctx2d.ellipse(0, 0, rad * 1.55, rad * 0.72, 0, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.restore();
      }
      ctx2d.fillStyle = inkAccent;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (sketchKind === 'journey') {
      const span = Math.min(130, (availW * 0.34) / sketchScale);
      if (roughCanvas && drawP > 0.01) {
        const arc = roughCanvas.generator.curve(
          [
            [-span, 12],
            [-span * 0.35, -20],
            [span * 0.35, 16],
            [span, -10],
          ],
          { stroke: inkAccent, strokeWidth: sw(2.6), roughness: 1.05, seed: _activeSceneSeed + 3201 }
        );
        drawOnDrawable(ctx2d, roughCanvas, arc, drawP, { stroke: inkAccent, strokeWidth: sw(2.6) });
      }
      ctx2d.fillStyle = inkMuted;
      ctx2d.beginPath();
      ctx2d.arc(-span, 12, 4.5, 0, Math.PI * 2);
      ctx2d.fill();
      if (drawP > 0.85) {
        ctx2d.fillStyle = inkAccent;
        ctx2d.beginPath();
        ctx2d.arc(span, -10, 5.2, 0, Math.PI * 2);
        ctx2d.fill();
      }
    } else if (sketchKind === 'orbit') {
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.0);
      ctx2d.beginPath();
      ctx2d.ellipse(0, 0, 88, 22, -0.08, 0, Math.PI * 2);
      ctx2d.stroke();
      for (let d = 0; d < 3; d++) {
        const ang = tSec * 1.15 + (d * Math.PI * 2) / 3;
        const dx = Math.cos(ang) * 88;
        const dy = Math.sin(ang) * 22;
        ctx2d.fillStyle = d === 0 ? inkAccent : inkMuted;
        ctx2d.beginPath();
        ctx2d.arc(dx, dy, d === 0 ? 5.2 : 3.6, 0, Math.PI * 2);
        ctx2d.fill();
      }
    } else if (sketchKind === 'cups_steam') {
      for (const offset of [-34, 34]) {
        ctx2d.strokeStyle = inkMuted;
        ctx2d.lineWidth = sw(2.4);
        ctx2d.beginPath();
        ctx2d.roundRect(offset - 14, -4, 28, 24, [2, 2, 8, 8]);
        ctx2d.stroke();
        ctx2d.beginPath();
        ctx2d.arc(offset + (offset < 0 ? -14 : 14), 8, 6.5, offset < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, offset < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
        ctx2d.stroke();
        for (let s = 0; s < 2; s++) {
          const ph = (tSec * 0.55 + s * 0.5 + (offset > 0 ? 0.25 : 0)) % 1;
          const sy = -8 - ph * 22;
          const sway = Math.sin(tSec * 3.2 + s * 2 + offset) * 3.5;
          ctx2d.save();
          ctx2d.globalAlpha = intro.alpha * Math.sin(ph * Math.PI) * 0.85;
          ctx2d.strokeStyle = inkAccent;
          ctx2d.lineWidth = sw(2.0);
          ctx2d.beginPath();
          ctx2d.moveTo(offset - 4 + s * 8, sy + 10);
          ctx2d.quadraticCurveTo(offset - 4 + s * 8 + sway, sy + 5, offset - 4 + s * 8 - sway, sy);
          ctx2d.stroke();
          ctx2d.restore();
        }
      }
    } else if (sketchKind === 'bridge_thread') {
      const span = Math.min(124, (availW * 0.30) / sketchScale);
      const sag = 18 + Math.sin(tSec * 2.0) * 4;
      if (roughCanvas && drawP > 0.01) {
        const thread = roughCanvas.generator.curve(
          [[-span, -6], [-span * 0.4, sag], [span * 0.4, sag], [span, -6]],
          { stroke: '#D93829', strokeWidth: sw(2.5), roughness: 1.0, seed: _activeSceneSeed + 3311 }
        );
        drawOnDrawable(ctx2d, roughCanvas, thread, drawP, { stroke: '#D93829', strokeWidth: sw(2.5) });
      }
      ctx2d.fillStyle = inkMuted;
      ctx2d.beginPath();
      ctx2d.arc(-span, -6, 4.5, 0, Math.PI * 2);
      ctx2d.arc(span, -6, 4.5, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (sketchKind === 'umbrella_rain') {
      ctx2d.strokeStyle = inkAccent;
      ctx2d.lineWidth = sw(2.5);
      ctx2d.beginPath();
      ctx2d.arc(0, 4, 28, Math.PI, 0);
      ctx2d.closePath();
      ctx2d.stroke();
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.3);
      ctx2d.beginPath();
      ctx2d.moveTo(0, 4);
      ctx2d.lineTo(0, 24);
      ctx2d.arc(4.5, 24, 4.5, Math.PI, 0, true);
      ctx2d.stroke();
      for (let r = 0; r < 4; r++) {
        const ph = (tSec * 1.1 + r * 0.25) % 1;
        const rx = -46 + r * 31;
        const ry = -26 + ph * 40;
        ctx2d.save();
        ctx2d.globalAlpha = intro.alpha * Math.sin(ph * Math.PI) * 0.7;
        ctx2d.strokeStyle = inkMuted;
        ctx2d.lineWidth = sw(1.9);
        ctx2d.beginPath();
        ctx2d.moveTo(rx, ry);
        ctx2d.lineTo(rx - 4, ry + 9);
        ctx2d.stroke();
        ctx2d.restore();
      }
    } else if (sketchKind === 'house_warm') {
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.4);
      ctx2d.beginPath();
      ctx2d.moveTo(-26, 2);
      ctx2d.lineTo(0, -22);
      ctx2d.lineTo(26, 2);
      ctx2d.moveTo(-20, 2);
      ctx2d.lineTo(-20, 24);
      ctx2d.lineTo(20, 24);
      ctx2d.lineTo(20, 2);
      ctx2d.stroke();
      const pulse = 0.72 + 0.28 * Math.sin(tSec * 2.6);
      ctx2d.save();
      ctx2d.globalAlpha = intro.alpha * pulse;
      ctx2d.fillStyle = inkAccent;
      ctx2d.fillRect(-6.5, 6, 13, 13);
      ctx2d.restore();
    } else if (sketchKind === 'roots_sprout') {
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.0);
      ctx2d.beginPath();
      ctx2d.moveTo(-76, 0);
      ctx2d.lineTo(76, 0);
      ctx2d.stroke();
      ctx2d.strokeStyle = inkAccent;
      ctx2d.lineWidth = sw(2.5);
      ctx2d.beginPath();
      ctx2d.moveTo(0, 0);
      ctx2d.lineTo(0, -22 * drawP);
      ctx2d.moveTo(0, -13 * drawP);
      ctx2d.quadraticCurveTo(13 * drawP, -24 * drawP, 17 * drawP, -16 * drawP);
      ctx2d.moveTo(0, -11 * drawP);
      ctx2d.quadraticCurveTo(-13 * drawP, -20 * drawP, -15 * drawP, -13 * drawP);
      ctx2d.stroke();
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.2);
      ctx2d.beginPath();
      ctx2d.moveTo(0, 0);
      ctx2d.quadraticCurveTo(-15 * drawP, 13 * drawP, -32 * drawP, 24 * drawP);
      ctx2d.moveTo(0, 0);
      ctx2d.quadraticCurveTo(15 * drawP, 13 * drawP, 32 * drawP, 24 * drawP);
      ctx2d.moveTo(0, 0);
      ctx2d.lineTo(2 * drawP, 26 * drawP);
      ctx2d.stroke();
    } else if (sketchKind === 'magnifier') {
      const gx = Math.sin(tSec * 1.6) * 58;
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.0);
      ctx2d.beginPath();
      ctx2d.moveTo(-88, 10);
      ctx2d.lineTo(88, 10);
      ctx2d.stroke();
      ctx2d.strokeStyle = inkAccent;
      ctx2d.lineWidth = sw(2.5);
      ctx2d.beginPath();
      ctx2d.arc(gx, -4, 14, 0, Math.PI * 2);
      ctx2d.moveTo(gx + 10, 6);
      ctx2d.lineTo(gx + 20, 16);
      ctx2d.stroke();
    } else if (sketchKind === 'coins_flow') {
      for (let c = 0; c < 6; c++) {
        const ph = (tSec * 0.42 + c / 6) % 1;
        const cxDot = lerp(-92, 92, ph);
        const cyDot = Math.sin(ph * Math.PI * 2) * 7;
        ctx2d.save();
        ctx2d.globalAlpha = intro.alpha * Math.sin(ph * Math.PI) * 0.88;
        ctx2d.strokeStyle = c % 2 === 0 ? inkAccent : inkMuted;
        ctx2d.lineWidth = sw(2.4);
        ctx2d.beginPath();
        ctx2d.arc(cxDot, cyDot, 7, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.restore();
      }
    } else if (sketchKind === 'hourglass') {
      // Rich editorial hourglass with wooden caps, curved glass bulbs, depleting upper sand,
      // fine falling sand grains, and accumulating lower mound (~145px tall inside headline_card)
      const sandP = clamp01((tSec / Math.max(2.6, durSec)) * 0.82 + 0.12);
      const topH = 29;
      const halfW = 21;

      ctx2d.strokeStyle = insideCard ? 'rgba(20, 21, 24, 0.65)' : inkMuted;
      ctx2d.lineWidth = sw(2.6);
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(-halfW - 4, -topH);
      ctx2d.lineTo(halfW + 4, -topH);
      ctx2d.moveTo(-halfW - 4, topH);
      ctx2d.lineTo(halfW + 4, topH);
      ctx2d.stroke();

      ctx2d.strokeStyle = insideCard ? 'rgba(20, 21, 24, 0.56)' : inkMuted;
      ctx2d.lineWidth = sw(2.4);
      ctx2d.beginPath();
      ctx2d.moveTo(-halfW, -topH);
      ctx2d.bezierCurveTo(-halfW, -10, -3.5, -5, -2.5, 0);
      ctx2d.bezierCurveTo(-3.5, 5, -halfW, 10, -halfW, topH);
      ctx2d.moveTo(halfW, -topH);
      ctx2d.bezierCurveTo(halfW, -10, 3.5, -5, 2.5, 0);
      ctx2d.bezierCurveTo(3.5, 5, halfW, 10, halfW, topH);
      ctx2d.stroke();

      const upperFrac = Math.max(0.14, 1 - sandP * 0.78);
      const upperY = -2 - upperFrac * 21;
      const upperW = Math.max(3, halfW * 0.84 * upperFrac);
      ctx2d.save();
      ctx2d.fillStyle = inkAccent;
      ctx2d.globalAlpha = intro.alpha * 0.88;
      ctx2d.beginPath();
      ctx2d.moveTo(-upperW, upperY);
      ctx2d.lineTo(upperW, upperY);
      ctx2d.lineTo(0, -1.5);
      ctx2d.closePath();
      ctx2d.fill();

      const lowerH = 5 + sandP * 19;
      const lowerW = Math.min(halfW - 2.5, 7 + sandP * 12);
      ctx2d.beginPath();
      ctx2d.moveTo(-lowerW, topH - 2);
      ctx2d.quadraticCurveTo(0, topH - 2 - lowerH * 1.15, lowerW, topH - 2);
      ctx2d.closePath();
      ctx2d.fill();

      ctx2d.strokeStyle = inkAccent;
      ctx2d.lineWidth = sw(1.5);
      ctx2d.beginPath();
      ctx2d.moveTo(0, 0);
      ctx2d.lineTo(0, topH - 3 - lowerH * 0.65);
      ctx2d.stroke();
      for (let g = 0; g < 4; g++) {
        const gPh = (tSec * 1.6 + g * 0.25) % 1;
        const gy = lerp(1, topH - 4 - lowerH * 0.55, gPh);
        const gx = Math.sin(g * 3.1 + tSec * 6) * 1.1;
        ctx2d.beginPath();
        ctx2d.arc(gx, gy, 1.45, 0, Math.PI * 2);
        ctx2d.fill();
      }
      ctx2d.restore();
    } else {
      const rad = 28;
      if (roughCanvas) {
        const dial = roughCanvas.generator.circle(0, 0, rad * 2, {
          stroke: inkMuted,
          strokeWidth: sw(2.2),
          roughness: 1.0,
          seed: _activeSceneSeed + 3251,
        });
        drawOnDrawable(ctx2d, roughCanvas, dial, drawP, { stroke: inkMuted, strokeWidth: sw(2.2) });
      }
      const ang1 = -Math.PI / 2 + tSec * 0.55;
      const ang2 = -Math.PI / 2 + tSec * 0.12;
      ctx2d.strokeStyle = inkAccent;
      ctx2d.lineWidth = sw(2.5);
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(0, 0);
      ctx2d.lineTo(Math.cos(ang1) * (rad * 0.68), Math.sin(ang1) * (rad * 0.68));
      ctx2d.stroke();
      ctx2d.strokeStyle = inkMuted;
      ctx2d.lineWidth = sw(2.1);
      ctx2d.beginPath();
      ctx2d.moveTo(0, 0);
      ctx2d.lineTo(Math.cos(ang2) * (rad * 0.45), Math.sin(ang2) * (rad * 0.45));
      ctx2d.stroke();
      ctx2d.fillStyle = inkAccent;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx2d.fill();
    }
    ctx2d.restore();
  } else if (mode === 'beat_dots') {
    const dotCount = 5;
    const gap = 28;
    const totalW = (dotCount - 1) * gap;
    const activeIdx =
      Number.isInteger(Number(props._sceneIndex)) && Number(props._totalScenes) > 1
        ? Math.min(dotCount - 1, Math.floor((Number(props._sceneIndex) / Math.max(1, Number(props._totalScenes))) * dotCount))
        : Math.min(dotCount - 1, Math.floor((tSec / durSec) * dotCount));
    for (let i = 0; i < dotCount; i++) {
      const dx = -totalW / 2 + i * gap;
      const isAct = i === activeIdx;
      ctx2d.beginPath();
      ctx2d.arc(dx, 0, isAct ? 6.5 : 4.5, 0, Math.PI * 2);
      if (isAct) {
        ctx2d.fillStyle = inkAccent;
        ctx2d.fill();
      } else {
        ctx2d.strokeStyle = inkMuted;
        ctx2d.lineWidth = 2;
        ctx2d.stroke();
      }
    }
  }

  ctx2d.restore();
}

/**
 * V4.3.1 Modern Editorial Word Highlight:
 * - Dark theme: rounded 8px translucent luminous amber/coral glass pill + crisp subtle glass rim (NO muddy brown!).
 * - Light / Cream paper: soft documentary warm amber (rgba(245,158,11,0.26)) or coral (rgba(239,68,68,0.18)) brush (NO neon yellow!).
 */
function drawHighlighterStroke(x, y, w, h, progress, color = '', opts = {}) {
  const p = easeOutCubic(clamp01(progress));
  if (p <= 0.01) return;
  const curW = Math.max(12, w * p);

  const isLightMode =
    opts.isLight !== undefined
      ? Boolean(opts.isLight)
      : opts.mode === 'paper_brush'
        ? true
        : opts.mode === 'dark_glass'
          ? false
          : _activeProps?.theme === 'newsprint';
  const isDanger =
    opts.variant === 'danger' ||
    opts.variant === 'warning' ||
    /rgba?\(\s*(201|217|239|220|255)\s*,\s*(42|56|68|38|90|107)\s*,/i.test(String(color || ''));

  ctx.save();
  if (!isLightMode) {
    // Dark theme: clean rounded glass pill (radius 8px) with bright warm amber/coral glass tint + thin border
    const r = opts.radius ?? 8;
    const fillCol = isDanger ? 'rgba(255, 107, 107, 0.20)' : 'rgba(255, 190, 66, 0.20)';
    const borderCol = isDanger ? 'rgba(255, 107, 107, 0.38)' : 'rgba(255, 209, 102, 0.35)';
    ctx.beginPath();
    ctx.roundRect(x, y, curW, h, r);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  } else {
    // Light / Cream paper card: soft warm documentary amber or coral brush stroke (never fluorescent yellow)
    const brushCol = isDanger ? 'rgba(239, 68, 68, 0.18)' : 'rgba(245, 158, 11, 0.26)';
    const r = opts.radius ?? 7;
    ctx.beginPath();
    ctx.roundRect(x - 2, y + 1, curW + 4, h - 2, r);
    ctx.fillStyle = brushCol;
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Minimal Editorial Money / Currency Coin Icon (for rolling_counter icon: "money").
 */
function drawMoneyIcon(cx, cy, size = 116, pulse = 0, accent = COLORS.amber, symbol = '$') {
  const s = size / 116;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(229, 169, 60, ${0.12 + pulse * 0.05})`;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(229, 169, 60, 0.45)';
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = fontSpec('mono', 62, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 0, 3);
  ctx.restore();
}

/**
 * Minimal Editorial Target / Goal Bullseye Icon (for rolling_counter icon: "target" & timeline_strip endVariant: "goal").
 */
function drawTargetIcon(cx, cy, size = 112, pulse = 0, accent = COLORS.amber) {
  const s = size / 112;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  // Subtle golden halo
  const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
  halo.addColorStop(0, `rgba(229, 169, 60, ${0.22 + pulse * 0.08})`);
  halo.addColorStop(1, 'rgba(229, 169, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();

  // Concentric rings
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 29, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  // Crisp angled arrow pointing into bullseye
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(46, -46);
  ctx.lineTo(10, -10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(46, -46);
  ctx.lineTo(28, -46);
  ctx.moveTo(46, -46);
  ctx.lineTo(46, -28);
  ctx.stroke();

  ctx.restore();
}

/**
 * Template 1: rolling_counter (Dynamic Icon + Tabular Anti-Jitter Digits + Theme + Rough.js Emphasis)
 */
function drawRollingCounter(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const accent = props.accentColor || th.accent;
  const introAlpha = easeOutCubic(clamp01(currentMs / 340));
  const badgeSpring = easeOutBack(clamp01(currentMs / 500), 1.55);
  const numSpring = easeOutBack(clamp01((currentMs - 60) / 560), 1.35);
  const spinDurMs =
    Number(props.countDurationMs) || Math.min(2200, Math.max(650, durationMs * 0.62));
  const countProgress = easeOutExpo(clamp01(currentMs / spinDurMs));
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 240);

  const rawFromVal = Number(props.fromValue ?? props.startValue ?? 0) || 0;
  const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
  // CRITICAL BUG FIX: When target === 0 (or start === target), NEVER count down from a positive value ($12 -> $0)!
  const isStaticTarget = toVal === 0 || rawFromVal === toVal;
  const fromVal = isStaticTarget ? toVal : rawFromVal;
  const decimals =
    props.decimals !== undefined && props.decimals !== null && props.decimals !== ''
      ? Math.max(0, Math.min(4, Math.floor(Number(props.decimals) || 0)))
      : 0;
  // V3.7: Lock solidly onto exact toVal once count reaches >= 99.2% (never stop at an intermediate value like 498)
  const rawVal = isStaticTarget || countProgress >= 0.992 ? toVal : lerp(fromVal, toVal, countProgress);
  const currentVal = decimals === 0 ? Math.round(rawVal) : Number(rawVal.toFixed(decimals));
  const useCommas = props.format !== 'plain';
  const formatted = formatMetricNumber(currentVal, {
    prefix: props.prefix || '',
    suffix: props.suffix || '',
    decimals,
    useCommas,
  });

  // Local Lucide icons ONLY — legacy red exclamation car icon completely removed!
  // V4.0.2: On Turkish / TL / lira scenes, NEVER draw a "$" dollar icon under a TL metric — draw crisp "₺" instead!
  const rawIcon = String(props.icon || 'none').trim().toLowerCase();
  const isTlScene =
    (isTurkishProps(props) || /\b(tl|lira)\b|₺/iu.test(`${props.prefix || ''} ${props.suffix || ''} ${props.topBadge || ''} ${props.subtitle || ''}`)) &&
    !/\$|\b(usd|dolar)\b/iu.test(`${props.prefix || ''} ${props.suffix || ''}`);
  const isLiraBadgeIcon = isTlScene && (rawIcon === 'dollar' || rawIcon === 'money' || rawIcon === 'lira');
  const resolvedIcon =
    !rawIcon || rawIcon === 'none' || rawIcon === 'car' || rawIcon === 'car_alert'
      ? 'none'
      : isLiraBadgeIcon
        ? 'lira_glyph'
        : sanitizeIconName(rawIcon, 'sparkles');
  const hasBottomElement = resolvedIcon !== 'none' || Boolean(props.subtitle);

  ctx.save();
  ctx.globalAlpha = introAlpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // V4.1 Clean Canvas: Top pill badges are OFF by default (showTopBadges: false)
  const rawTopBadge = props.showTopBadges === true ? cleanDisplayText(props.topBadge || props.yearBadge || props.eyebrow || '') : '';
  const topBadge = rawTopBadge ? smartUpper(localizeLabel(rawTopBadge, props)) : '';
  const numBaseY = hasBottomElement ? 465 : 530;
  const pillBaseY = hasBottomElement ? 265 : 315;
  const barBaseY = numBaseY + 128;

  if (topBadge) {
    ctx.save();
    ctx.font = fontSpec('mono', 32, 800);
    const pillW = Math.max(150, ctx.measureText(topBadge).width + 64);
    const pillCy = pillBaseY + (1 - badgeSpring) * 26;
    const pillScale = 0.84 + 0.16 * badgeSpring;

    ctx.translate(WIDTH / 2, pillCy);
    ctx.scale(pillScale, pillScale);
    drawRoundedRect(-pillW / 2, -30, pillW, 60, 999);
    ctx.fillStyle = th.badgeFill;
    ctx.fill();
    ctx.strokeStyle = th.badgeStroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillText(topBadge, 0, 1);
    ctx.restore();
  }

  // Hero rolling number with tabular fixed-width digit slots (zero horizontal jitter!)
  // Static-zero uses lively scale 0.82 -> 1.0 spring entrance instead of fake countdown
  const staticPopSpring = easeOutBack(clamp01((currentMs - 40) / 560), 1.45);
  const numY = numBaseY + (1 - (isStaticTarget ? staticPopSpring : numSpring)) * 28;
  const numScale = isStaticTarget ? 0.82 + 0.18 * staticPopSpring : 0.9 + 0.1 * numSpring;
  const isDangerAccent = /d93829|c92a1e|ef4444|dc2626|ff5252|ff6b6b/i.test(String(accent));
  const heroNumFs = formatted.length > 10 ? 156 : formatted.length > 7 ? 178 : 204;

  // V4.3.1: Soft centered radial golden-amber glow halo behind the hero stat (bounded strictly inside canvas so ProRes corners stay [0,0,0,0]!)
  const isTransparentMode = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');
  if (!isTransparentMode) {
    ctx.save();
    const haloRx = 460;
    const haloRy = 220;
    ctx.translate(WIDTH / 2, numY);
    ctx.scale(1, haloRy / haloRx);
    const haloGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, haloRx);
    if (th.isLight) {
      haloGrad.addColorStop(0, isDangerAccent ? 'rgba(239, 68, 68, 0.10)' : 'rgba(245, 158, 11, 0.11)');
      haloGrad.addColorStop(0.55, isDangerAccent ? 'rgba(239, 68, 68, 0.03)' : 'rgba(245, 158, 11, 0.03)');
      haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else {
      haloGrad.addColorStop(0, isDangerAccent ? 'rgba(255, 90, 90, 0.16)' : 'rgba(255, 190, 66, 0.16)');
      haloGrad.addColorStop(0.52, isDangerAccent ? 'rgba(255, 90, 90, 0.05)' : 'rgba(255, 190, 66, 0.05)');
      haloGrad.addColorStop(1, 'rgba(255, 190, 66, 0)');
    }
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, 0, haloRx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(WIDTH / 2, numY);
  ctx.scale(numScale, numScale);
  if (!th.isLight) {
    ctx.shadowColor = isDangerAccent ? 'rgba(255, 90, 90, 0.28)' : 'rgba(255, 190, 66, 0.28)';
    ctx.shadowBlur = 28 + pulse * 6;
  }
  // V4.3.1: Subtle vertical luminous cream-to-gold gradient on the hero number
  const numGrad = ctx.createLinearGradient(0, -heroNumFs * 0.56, 0, heroNumFs * 0.52);
  if (th.isLight) {
    if (isDangerAccent) {
      numGrad.addColorStop(0, '#DC2626');
      numGrad.addColorStop(1, '#991B1B');
    } else {
      numGrad.addColorStop(0, '#D97706');
      numGrad.addColorStop(1, '#92400E');
    }
  } else if (isDangerAccent) {
    numGrad.addColorStop(0, '#FFE4E6');
    numGrad.addColorStop(0.42, '#FF7B7B');
    numGrad.addColorStop(1, '#DC2626');
  } else {
    numGrad.addColorStop(0, '#FFF7E0');
    numGrad.addColorStop(0.45, '#FFD166');
    numGrad.addColorStop(1, '#E59A24');
  }
  ctx.fillStyle = numGrad;
  ctx.font = fontSpec('mono', heroNumFs, 800);
  const numWidth = drawTabularNumber(formatted, 0, 0);
  ctx.shadowBlur = 0;
  ctx.restore();

  // Optional Rough.js hand-drawn circle / arrow / accentStyle around the hero number (only when explicitly requested with non-default style or handDrawnCircle)
  const roughCfg =
    props.roughEmphasis ||
    (props.handDrawnCircle && props.handDrawnArrow
      ? { type: 'both' }
      : props.handDrawnCircle
        ? { type: 'circle' }
        : props.handDrawnArrow
          ? { type: 'arrow' }
          : null);
  const roughDelay = isStaticTarget
    ? Math.min(520, durationMs * 0.25)
    : Math.min(spinDurMs * 0.72, durationMs * 0.55);
  if (props.accentStyle && props.accentStyle !== 'hand_circle' && props.accentStyle !== 'none') {
    drawEditorialAccent(
      props.accentStyle,
      { cx: WIDTH / 2, cy: numY - 4, w: Math.max(360, numWidth + 110), h: 175 },
      currentMs,
      roughDelay,
      { color: roughCfg?.color || COLORS.danger, isLight: th.isLight }
    );
  } else if (roughCfg && (props.handDrawnCircle === true || props.handDrawnArrow === true || props.accentStyle === 'hand_circle')) {
    drawRoughEmphasis(
      roughCfg,
      { cx: WIDTH / 2, cy: numY - 4, w: Math.max(440, numWidth + 150), h: 220 },
      currentMs,
      roughDelay
    );
  }

  // V4.3.1: Sleek modern fading gradient divider line (transparent -> #FFBE42 -> transparent) replacing chunky solid bar
  const divP = isStaticTarget
    ? easeOutCubic(clamp01(currentMs / 480))
    : Math.max(0.28, easeOutCubic(countProgress));
  const divMaxW = Math.min(820, Math.max(440, numWidth + 180));
  const divW = Math.max(48, divMaxW * divP);
  const divX = WIDTH / 2 - divW / 2;
  ctx.save();
  const divGrad = ctx.createLinearGradient(divX, barBaseY, divX + divW, barBaseY);
  if (isDangerAccent) {
    divGrad.addColorStop(0, 'rgba(255, 107, 107, 0)');
    divGrad.addColorStop(0.22, 'rgba(255, 107, 107, 0.55)');
    divGrad.addColorStop(0.5, th.isLight ? '#DC2626' : '#FF6B6B');
    divGrad.addColorStop(0.78, 'rgba(255, 107, 107, 0.55)');
    divGrad.addColorStop(1, 'rgba(255, 107, 107, 0)');
  } else {
    divGrad.addColorStop(0, 'rgba(255, 190, 66, 0)');
    divGrad.addColorStop(0.22, 'rgba(255, 190, 66, 0.55)');
    divGrad.addColorStop(0.5, th.isLight ? '#D97706' : '#FFBE42');
    divGrad.addColorStop(0.78, 'rgba(255, 190, 66, 0.55)');
    divGrad.addColorStop(1, 'rgba(255, 190, 66, 0)');
  }
  if (!th.isLight) {
    ctx.shadowColor = isDangerAccent ? 'rgba(255, 90, 90, 0.32)' : 'rgba(255, 190, 66, 0.34)';
    ctx.shadowBlur = 12;
  }
  drawRoundedRect(divX, barBaseY, divW, 3.5, 2);
  ctx.fillStyle = divGrad;
  ctx.fill();
  ctx.restore();

  // Dynamic bottom icon strictly from local 46 Lucide SVG registry (no legacy car icon!)
  if (resolvedIcon !== 'none') {
    const iconT = clamp01((currentMs - 200) / 520);
    const iconAlpha = easeOutCubic(iconT);
    const iconSpring = easeOutBack(iconT, 1.4);
    if (iconAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = introAlpha * iconAlpha;
      const iconY = 768 + (1 - iconSpring) * 26;
      const popScale = 0.78 + 0.22 * iconSpring;
      const boxSize = 112 * popScale;
      const bx = WIDTH / 2 - boxSize / 2;
      const by = iconY - boxSize / 2;
      drawRoundedRect(bx, by, boxSize, boxSize, 26);
      ctx.fillStyle = th.badgeFill;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      const iconSz = 56 * popScale;
      if (resolvedIcon === 'lira_glyph') {
        ctx.fillStyle = accent;
        ctx.font = fontSpec('mono', Math.round(58 * popScale), 700);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('₺', WIDTH / 2, iconY + 3);
      } else {
        drawIcon(ctx, resolvedIcon, WIDTH / 2 - iconSz / 2, iconY - iconSz / 2, iconSz, accent, 2.2);
      }
      ctx.restore();
    }
  } else if (props.subtitle) {
    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('body', 34, 600);
    ctx.fillText(cleanDisplayText(props.subtitle), WIDTH / 2, barBaseY + 95);
  }

  ctx.restore();
}

/**
 * Template 2: bar_chart (Clean Flexible Formatting + Theme + Spring Pop + Rough.js Emphasis)
 */
function resolveUnitAffixes(props = {}) {
  let prefix = props.prefix !== undefined && props.prefix !== null ? String(props.prefix) : '';
  let suffix = props.suffix !== undefined && props.suffix !== null ? String(props.suffix) : '';
  const unit = String(props.unit || '').trim();
  if (unit && !prefix && !suffix) {
    if (/^[$€£₺]$/.test(unit)) {
      prefix = unit;
    } else if (/^[%xX+]$/.test(unit)) {
      suffix = unit;
    } else {
      suffix = ` ${unit}`;
    }
  }
  return { prefix, suffix };
}

function smartUpper(str) {
  const s = formatNumbersInText(String(str || ''), _activeLang);
  return /[çğıöşüÇĞİÖŞÜ]/.test(s) ? s.toLocaleUpperCase('tr-TR') : s.toUpperCase();
}

function drawEditorialKicker(kicker, th, alpha = 1, yPos = 96, iconName = '') {
  // V4.1 Clean Canvas: Artificial top slide kicker pills are OFF by default (showTopBadges: false)
  if (_activeProps?.showTopBadges !== true) return;
  const txt = String(kicker || '').trim();
  if (!txt) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = fontSpec('mono', 20, 800);
  const label = smartUpper(txt);
  const hasIcon = Boolean(iconName && iconName !== 'none');
  const textW = ctx.measureText(label).width;
  const pillW = Math.min(820, textW + (hasIcon ? 64 : 40));
  const pillH = 40;
  const px = WIDTH / 2 - pillW / 2;
  const py = yPos - pillH / 2;
  drawRoundedRect(px, py, pillW, pillH, 999);
  ctx.fillStyle = th.badgeFill;
  ctx.fill();
  ctx.strokeStyle = th.badgeStroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (hasIcon) {
    drawIcon(ctx, iconName, px + 16, yPos - 10, 20, th.accent, 2.2);
  }
  ctx.fillStyle = th.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, WIDTH / 2 + (hasIcon ? 12 : 0), yPos + 1);
  ctx.restore();
}

function drawBarChart(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const rawList =
    Array.isArray(props.items) && props.items.length > 0
      ? props.items
      : Array.isArray(props.bars)
        ? props.bars
        : [];
  const bars = rawList.slice(0, 6);
  const intro = easeOutCubic(clamp01(currentMs / 400));
  const orientation = String(props.orientation || 'vertical').trim().toLowerCase() === 'horizontal' ? 'horizontal' : 'vertical';
  const { prefix: chartPrefix, suffix: chartSuffix } = resolveUnitAffixes(props);
  const chartDecimals = props.decimals;

  ctx.save();
  ctx.globalAlpha = intro;

  const showKicker = Boolean(props.showTopBadges === true && props.kicker);
  if (showKicker) {
    drawEditorialKicker(localizeLabel(props.kicker, props), th, intro, 94);
  }

  const localizedTitle = props.title ? localizeLabel(props.title, props) : '';
  if (localizedTitle) {
    const titleY = showKicker ? 158 : 165;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    const fSize = fitFontSize(localizedTitle, 1460, 52, 32, 700, 'display');
    ctx.font = fontSpec('display', fSize, 800);
    ctx.fillText(localizedTitle, WIDTH / 2, titleY);
    drawRoundedRect(WIDTH / 2 - 70, titleY + 44, 140, 5, 3);
    ctx.fillStyle = th.accent;
    ctx.fill();
  }

  if (orientation === 'horizontal' && bars.length > 0) {
    const maxVal = Math.max(...bars.map((b) => Number(b.value) || 0), 1) * 1.12;
    const labelRight = 460;
    const barLeft = 490;
    const barMaxW = 1040;
    const topY = props.title ? 268 : 210;
    const availH = 910 - topY;
    const rowStep = availH / bars.length;
    const barH = Math.min(82, Math.max(42, rowStep * 0.56));

    ctx.strokeStyle = th.axisLine;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(barLeft, topY - 14);
    ctx.lineTo(barLeft, topY + availH - 12);
    ctx.stroke();

    bars.forEach((bar, idx) => {
      const st = staggerProgress(currentMs / 1000, idx, 0.16, 0.14, Math.max(0.56, (durationMs / 1000) * 0.34), 0);
      const springP = st.pop;
      const valueP = st.p;
      const numericVal = Number(bar.value) || 0;
      const targetW = (numericVal / maxVal) * barMaxW;
      const w = numericVal <= 0 ? 10 : Math.max(12, targetW * springP);
      const cy = topY + rowStep * idx + rowStep * 0.5;
      const y = cy - barH / 2;
      const isHighlight = Boolean(bar.highlight);

      const rawBarLbl = localizeLabel(bar.label || '', props);
      const lbl = /^(usd|eur|gbp|\$|€|£|%|unit|units)$/i.test(rawBarLbl)
        ? (_activeLang === 'tr' ? `KALEM ${idx + 1}` : `ITEM ${idx + 1}`)
        : rawBarLbl;
      const lblFont = fitFontSize(lbl, 310, 30, 20, isHighlight ? 800 : 700, 'body');
      ctx.font = fontSpec('body', lblFont, isHighlight ? 800 : 700);
      ctx.fillStyle = isHighlight ? th.text : th.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, labelRight, cy);

      drawRoundedRect(barLeft + 2, y, barMaxW, barH, [0, 14, 14, 0]);
      ctx.fillStyle = th.barTrack;
      ctx.fill();

      ctx.save();
      if (isHighlight && !th.isLight) {
        ctx.shadowColor = 'rgba(229, 169, 60, 0.36)';
        ctx.shadowBlur = 24;
      }
      drawRoundedRect(barLeft + 2, y, w, barH, [0, 14, 14, 0]);
      ctx.fillStyle = isHighlight ? th.accent : th.barMuted;
      ctx.fill();
      ctx.restore();

      // Deterministic Rough.js editorial texture: hachure + crisp frame on highlighted bar, thin hand border on muted bars
      if (rc && w > 18) {
        const barSeed = _activeSceneSeed + 31 + idx * 13;
        if (isHighlight) {
          rc.rectangle(barLeft + 2, y, Math.max(18, w), barH, {
            fill: th.isLight ? 'rgba(201, 42, 30, 0.24)' : 'rgba(255, 245, 220, 0.22)',
            fillStyle: 'hachure',
            hachureAngle: -41,
            hachureGap: 11,
            fillWeight: 1.8,
            stroke: th.danger,
            strokeWidth: 2.6,
            roughness: 1.25,
            bowing: 1.1,
            seed: barSeed,
          });
        } else {
          rc.rectangle(barLeft + 2, y, Math.max(18, w), barH, {
            stroke: th.isLight ? 'rgba(20, 21, 24, 0.26)' : 'rgba(242, 239, 233, 0.20)',
            strokeWidth: 1.5,
            roughness: 0.9,
            seed: barSeed,
          });
        }
      }

      const itemPrefix = bar.prefix !== undefined ? bar.prefix : chartPrefix;
      const itemSuffix = bar.suffix !== undefined ? bar.suffix : chartSuffix;
      const itemDecimals =
        bar.decimals !== undefined && bar.decimals !== null && bar.decimals !== ''
          ? bar.decimals
          : chartDecimals !== undefined && chartDecimals !== null && chartDecimals !== ''
            ? chartDecimals
            : Number.isInteger(numericVal)
              ? 0
              : 1;
      const valText = formatMetricNumber(numericVal * valueP, {
        prefix: itemPrefix,
        suffix: itemSuffix,
        decimals: itemDecimals,
        useCommas: true,
      });
      ctx.font = fontSpec('mono', 34, 800);
      ctx.fillStyle = isHighlight ? th.accent : th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(valText, Math.min(WIDTH - 190, barLeft + w + 24), cy);
    });

    ctx.restore();
    return;
  }

  const chartLeft = 250;
  const chartRight = WIDTH - 250;
  const chartTop = 310;
  const chartBottom = 830;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  ctx.strokeStyle = th.dashLine;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);
  for (let i = 0; i <= 4; i++) {
    const y = chartBottom - (chartH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.strokeStyle = th.axisLine;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(chartLeft, chartBottom);
  ctx.lineTo(chartRight, chartBottom);
  ctx.stroke();

  if (bars.length > 0) {
    const maxVal = Math.max(...bars.map((b) => Number(b.value) || 0), 1) * 1.15;
    const slotW = chartW / bars.length;
    const barW = Math.min(185, slotW * 0.56);

    bars.forEach((bar, idx) => {
      const delayMs = 180 + idx * 155;
      const growDur = Math.max(640, durationMs * 0.38);
      const st = staggerProgress(currentMs / 1000, idx, 0.18, 0.155, growDur / 1000, 0);
      const springP = st.pop;
      const valueP = st.p;
      const numericVal = Number(bar.value) || 0;
      const targetH = (numericVal / maxVal) * chartH;
      const h = numericVal <= 0 ? 6 : Math.max(8, targetH * springP);
      const x = chartLeft + slotW * idx + (slotW - barW) / 2;
      const y = chartBottom - h;
      const isHighlight = Boolean(bar.highlight);

      ctx.save();
      if (isHighlight && !th.isLight) {
        ctx.shadowColor = 'rgba(229, 169, 60, 0.38)';
        ctx.shadowBlur = 28;
      }
      drawRoundedRect(x, y, barW, h, [14, 14, 0, 0]);
      ctx.fillStyle = isHighlight ? th.accent : th.barMuted;
      ctx.fill();
      ctx.restore();

      if (rc && h > 16) {
        const barSeed = _activeSceneSeed + 57 + idx * 11;
        if (isHighlight) {
          rc.rectangle(x, y, barW, h, {
            fill: th.isLight ? 'rgba(201, 42, 30, 0.22)' : 'rgba(255, 245, 220, 0.20)',
            fillStyle: 'hachure',
            hachureAngle: -41,
            hachureGap: 12,
            fillWeight: 1.8,
            stroke: th.danger,
            strokeWidth: 2.5,
            roughness: 1.25,
            seed: barSeed,
          });
        } else {
          rc.rectangle(x, y, barW, h, {
            stroke: th.isLight ? 'rgba(20, 21, 24, 0.25)' : 'rgba(242, 239, 233, 0.18)',
            strokeWidth: 1.5,
            roughness: 0.9,
            seed: barSeed,
          });
        }
      }

      const itemPrefix = bar.prefix !== undefined ? bar.prefix : chartPrefix;
      const itemSuffix = bar.suffix !== undefined ? bar.suffix : chartSuffix;
      const itemDecimals =
        bar.decimals !== undefined && bar.decimals !== null && bar.decimals !== ''
          ? bar.decimals
          : chartDecimals !== undefined && chartDecimals !== null && chartDecimals !== ''
            ? chartDecimals
            : Number.isInteger(numericVal)
              ? 0
              : 1;
      const valText = formatMetricNumber(numericVal * valueP, {
        prefix: itemPrefix,
        suffix: itemSuffix,
        decimals: itemDecimals,
        useCommas: true,
      });

      ctx.fillStyle = isHighlight ? th.accent : th.text;
      ctx.font = fontSpec('mono', 38, 800);
      ctx.textAlign = 'center';
      const valW = ctx.measureText(valText).width;
      ctx.fillText(valText, x + barW / 2, y - 34);

      if (bar.roughEmphasis || (isHighlight && props.roughEmphasis)) {
        drawRoughEmphasis(
          bar.roughEmphasis || props.roughEmphasis,
          { cx: x + barW / 2, cy: y - 34, w: Math.max(150, valW + 58), h: 78 },
          currentMs,
          delayMs + growDur * 0.72
        );
      }

      const rawLblStr = localizeLabel(bar.label || '', props);
      const lblStr = /^(usd|eur|gbp|\$|€|£|%|unit|units)$/i.test(rawLblStr)
        ? (_activeLang === 'tr' ? `KALEM ${idx + 1}` : `ITEM ${idx + 1}`)
        : rawLblStr;
      const lblFont = fitFontSize(lblStr, Math.max(120, slotW - 18), 30, 18, 700, 'body');
      ctx.fillStyle = isHighlight ? th.text : th.muted;
      ctx.font = fontSpec('body', lblFont, 700);
      ctx.fillText(lblStr, x + barW / 2, chartBottom + 54);
    });
  }

  ctx.restore();
}

/**
 * Template 3: brand_vs / brand_comparison (Staggered Beat Split-Screen + Real Logos + Rough.js Emphasis)
 */
function drawBrandComparison(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const titleAlpha = easeOutCubic(clamp01(currentMs / 300));
  const leftT = clamp01(currentMs / 540);
  const vsT = clamp01((currentMs - 340) / 480);
  const rightT = clamp01((currentMs - 520) / 540);

  const leftSpring = easeOutBack(leftT, 1.45);
  const vsSpring = easeOutBack(vsT, 1.85);
  const rightSpring = easeOutBack(rightT, 1.45);
  const barAnim = easeOutCubic(clamp01((currentMs - 760) / Math.max(650, durationMs * 0.42)));

  ctx.save();
  ctx.globalAlpha = titleAlpha;

  if (props.title) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    ctx.font = fontSpec('display', 50, 800);
    ctx.fillText(props.title, WIDTH / 2, 155);
  }

  const cardW = 730;
  const cardH = 620;
  const cardY = 275;
  const gap = 110;
  const leftX = WIDTH / 2 - gap / 2 - cardW;
  const rightX = WIDTH / 2 + gap / 2;

  const drawSideCard = (side, x, slideDir, cardSpring, alphaT, roughDelayMs) => {
    if (!side || alphaT <= 0.01) return;
    const accent = side.color || th.muted;
    const accentUp = accent.toUpperCase();
    const isWarm = accentUp === '#FFAA00' || accentUp === '#E5A93C' || accentUp === '#D93829';
    const cx = x + (1 - cardSpring) * 64 * slideDir;
    const sc = 0.9 + 0.1 * cardSpring;

    ctx.save();
    ctx.globalAlpha = easeOutCubic(alphaT);
    ctx.translate(cx + cardW / 2, cardY + cardH / 2);
    ctx.scale(sc, sc);
    ctx.translate(-(cx + cardW / 2), -(cardY + cardH / 2));

    drawEditorialCardSurface(cx, cardY, cardW, cardH, 24, th, {
      borderColor: isWarm ? accent : undefined,
      borderWidth: isWarm ? 2.1 : 1.25,
    });

    drawRoundedRect(cx + 42, cardY + 38, 110, 7, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    // Treat legacy dummy placeholders (#1 / AVG) as empty so cards stay clean unless user provides real data
    const rawMetricVal = String(side.metricValue || '').trim();
    const isDummyVal = rawMetricVal === '' || rawMetricVal === '#1' || rawMetricVal.toUpperCase() === 'AVG';
    const rawMetricLbl = String(side.metricLabel || '').trim();
    const isDummyLbl = rawMetricLbl.toUpperCase() === 'FOCUS' || rawMetricLbl.toUpperCase() === 'BENCHMARK';
    const hasCustomMetric = !isDummyVal;

    if (hasCustomMetric) {
      // Data Comparison Mode (User provided explicit metric value)
      if (side.logo) {
        drawBrandLogo(side.logo, cx + cardW - 110, cardY + 112, 130, 112);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.text;
      ctx.font = fontSpec('display', 44, 800);
      ctx.fillText(side.brand || '', cx + 42, cardY + 115);

      if (rawMetricLbl && !isDummyLbl) {
        ctx.fillStyle = th.muted;
        ctx.font = fontSpec('body', 25, 700);
        ctx.fillText(rawMetricLbl.toLocaleUpperCase('tr-TR'), cx + 42, cardY + 215);
      }

      if (isWarm && !th.isLight) {
        ctx.shadowColor = accentUp === '#D93829' ? 'rgba(217, 56, 41, 0.36)' : 'rgba(229, 169, 60, 0.34)';
        ctx.shadowBlur = 24;
      }
      ctx.fillStyle = isWarm ? accent : th.text;
      ctx.font = fontSpec('mono', 104, 800);
      const metricW = ctx.measureText(rawMetricVal).width;
      ctx.fillText(rawMetricVal, cx + 42, cardY + 332);
      ctx.shadowBlur = 0;

      if (side.roughEmphasis) {
        drawRoughEmphasis(
          side.roughEmphasis,
          { cx: cx + 42 + metricW / 2, cy: cardY + 330, w: Math.max(230, metricW + 104), h: 154 },
          currentMs,
          roughDelayMs
        );
      }

      const trackW = cardW - 84;
      const trackY = cardY + 485;
      drawRoundedRect(cx + 42, trackY, trackW, 24, 12);
      ctx.fillStyle = th.barTrack;
      ctx.fill();

      const pct = clamp01((Number(side.barPercent) || 50) / 100);
      drawRoundedRect(cx + 42, trackY, Math.max(24, trackW * pct * barAnim), 24, 12);
      ctx.fillStyle = accent;
      ctx.fill();
    } else {
      // Clean Brand Showcase Mode: Centered Logo + Brand Name + Universal Icon (zero dummy text)
      const midX = cx + cardW / 2;
      const pulse = 0.5 + 0.5 * Math.sin(currentMs / 240);
      const logoKey = String(side.logo || side.brand || '').trim().toLowerCase();
      const hasKnownLogo =
        loadedLogos.has(logoKey) ||
        logoKey === 'bmw' ||
        logoKey === 'toyota' ||
        logoKey === 'ford';

      if (hasKnownLogo) {
        drawBrandLogo(logoKey, midX, cardY + 195, 220, 175);
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(midX, cardY + 195, 76, 0, Math.PI * 2);
        ctx.fillStyle = isWarm ? 'rgba(229, 169, 60, 0.12)' : 'rgba(148, 163, 184, 0.10)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.text;
        ctx.font = fontSpec('display', 58, 800);
        ctx.fillText(String(side.brand || '?').slice(0, 2).toUpperCase(), midX, cardY + 198);
        ctx.restore();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.text;
      ctx.font = fontSpec('mono', 56, 800);
      const brandLabel = String(side.brand || '').toUpperCase();
      const brandW = ctx.measureText(brandLabel).width;
      ctx.fillText(brandLabel, midX, cardY + 356);

      if (side.roughEmphasis && brandLabel) {
        drawRoughEmphasis(
          side.roughEmphasis,
          { cx: midX, cy: cardY + 356, w: Math.max(210, brandW + 76), h: 96 },
          currentMs,
          roughDelayMs
        );
      }

      ctx.fillStyle = th.cardBorder;
      ctx.fillRect(cx + 88, cardY + 422, cardW - 176, 2);

      if (slideDir < 0) {
        drawTargetIcon(midX, cardY + 516, 94, pulse, accent);
      } else {
        drawTargetIcon(midX, cardY + 516, 94, pulse, accent);
      }
    }
    ctx.restore();
  };

  drawSideCard(props.left, leftX, -1, leftSpring, leftT, 1050);
  drawSideCard(props.right, rightX, 1, rightSpring, rightT, 1300);

  if (vsT > 0.01) {
    ctx.save();
    ctx.globalAlpha = easeOutCubic(vsT);
    const vsScale = 0.45 + 0.55 * vsSpring;
    ctx.translate(WIDTH / 2, cardY + cardH / 2);
    ctx.scale(vsScale, vsScale);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fillStyle = th.bgOuter;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = th.accent;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.accent;
    ctx.font = fontSpec('body', 30, 800);
    ctx.fillText('VS', 0, 2);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Template 4: brand_alert_cards (Zero-Text International — Spring Overshoot Cards & Icons + subtle zoom-in)
 */
function drawBrandAlertCards(props, currentMs, durationMs) {
  const items = Array.isArray(props.items) ? props.items : [];
  const intro = easeOutCubic(clamp01(currentMs / 320));
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 200);
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const zoomTo = Number(props.subtleZoomTo) || 1.06;
  const sceneZoom = lerp(1.0, zoomTo, progress);

  const count = Math.max(1, items.length);
  const gap = 52;
  const sideMargin = 160;
  const cardW = (WIDTH - sideMargin * 2 - gap * (count - 1)) / count;
  const cardH = 740;
  const cardY = (HEIGHT - cardH) / 2;

  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.scale(sceneZoom, sceneZoom);
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);

  items.forEach((item, idx) => {
    const startDelay = Number(item.delayMs ?? idx * 650);
    const localT = clamp01((currentMs - startDelay) / 520);
    const alphaAnim = easeOutCubic(clamp01((currentMs - startDelay) / 280));
    const cardSpring = easeOutBack(localT, 1.55);
    const iconSpring = easeOutBack(clamp01((currentMs - (startDelay + 110)) / 500), 1.9);
    if (alphaAnim <= 0.01) return;

    const x = sideMargin + idx * (cardW + gap);
    const dy = (1 - cardSpring) * 62;
    const cy = cardY + dy;
    const cardScale = 0.89 + 0.11 * cardSpring;
    const isDanger = item.severity === 'danger' || item.icon === 'flame' || item.icon === 'warning_exclamation';
    const accent = item.accentColor || (isDanger ? COLORS.danger : COLORS.amber);

    const nextDelay =
      idx + 1 < items.length ? Number(items[idx + 1].delayMs ?? (idx + 1) * 650) : durationMs;
    const isActiveFocus = currentMs >= startDelay && currentMs < nextDelay + 150;

    ctx.save();
    ctx.globalAlpha = intro * alphaAnim;
    ctx.translate(x + cardW / 2, cy + cardH / 2);
    ctx.scale(cardScale, cardScale);
    ctx.translate(-(x + cardW / 2), -(cy + cardH / 2));

    // Card frame
    drawRoundedRect(x, cy, cardW, cardH, 28);
    ctx.fillStyle = COLORS.surface;
    ctx.fill();
    ctx.lineWidth = isActiveFocus ? 3.5 : 2;
    ctx.strokeStyle = isActiveFocus ? accent : 'rgba(255, 255, 255, 0.12)';
    ctx.stroke();

    // Top animated accent bar
    drawRoundedRect(x + 48, cy + 36, (cardW - 96) * clamp01(cardSpring), 7, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    // Top Half: High-resolution external SVG/PNG logo (or vector emblem placeholder)
    const centerX = x + cardW / 2;
    drawBrandLogo(item.logo || item.brand, centerX, cy + 215, cardW * 0.62, 210);

    // Subtle divider line between logo & hazard icon
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x + 56, cy + 372, cardW - 112, 2);

    // Bottom Half: Large Universal Hazard Vector Icon with playful spring pop
    const iconY = cy + 545;
    const iconPulse = isActiveFocus ? pulse : pulse * 0.4;
    const iconPopScale = Math.max(0.01, 0.62 + 0.38 * iconSpring);
    ctx.save();
    ctx.translate(centerX, iconY);
    ctx.scale(iconPopScale, iconPopScale);
    if (item.icon === 'flame') {
      drawFlameIcon(0, 0, 132, iconPulse);
    } else if (item.icon === 'check_engine') {
      drawCheckEngineIcon(0, 0, 132, iconPulse);
    } else {
      drawWarningTriangleIcon(0, 0, 132, iconPulse, true);
    }
    ctx.restore();

    ctx.restore();
  });

  ctx.restore();
}

/**
 * Template 5: park_outside_hazard (Zero-Text International — Spring Warning Triangle + Crossed-Out Garage & Car)
 */
function drawParkOutsideHazard(props, currentMs) {
  const intro = easeOutCubic(clamp01(currentMs / 320));
  const springIn = easeOutBack(clamp01(currentMs / 520), 1.5);
  const slashProgress = clamp01((currentMs - 450) / 850);
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 200);

  ctx.save();
  ctx.globalAlpha = intro;

  // Pulsing red emergency background radial glow
  const redGlow = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 40, WIDTH / 2, HEIGHT / 2, 820);
  redGlow.addColorStop(0, `rgba(239, 68, 68, ${0.15 + pulse * 0.10})`);
  redGlow.addColorStop(0.55, 'rgba(255, 170, 0, 0.04)');
  redGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = redGlow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Moving diagonal caution hazard strips top & bottom
  const drawHazardBar = (yPos) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(48, yPos, WIDTH - 96, 20);
    ctx.clip();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fillRect(48, yPos, WIDTH - 96, 20);
    ctx.fillStyle = 'rgba(255, 170, 0, 0.60)';
    const offset = (currentMs / 16) % 64;
    for (let x = -64 + offset; x < WIDTH + 64; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, yPos + 20);
      ctx.lineTo(x + 28, yPos + 20);
      ctx.lineTo(x + 44, yPos);
      ctx.lineTo(x + 16, yPos);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawHazardBar(52);
  drawHazardBar(HEIGHT - 72);

  // Upper Center: Large pulsing red Warning Triangle (!)
  const triScale = (0.78 + 0.22 * springIn) * (1 + pulse * 0.05);
  drawWarningTriangleIcon(WIDTH / 2, 250, 170 * triScale, pulse, false);

  // Lower Center: Universal animated "Crossed-Out Garage + Car" vector symbol
  const garageScale = 0.84 + 0.16 * springIn;
  drawCrossedOutGarageIcon(WIDTH / 2, 650, 1.38 * garageScale, slashProgress, pulse);

  ctx.restore();
}

/**
 * Template 6: headline_card (Kanıt / Küpür Kartı)
 * Warm off-white (#F4F1EA) slightly tilted paper card with optional news/document image,
 * bold editorial headline, animated yellow highlighter stroke, and optional rough.js annotation.
 */
function drawHeadlineCard(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const hasImage = Boolean(props.image && loadedImages.get(props.image));

  // V3.9 Mobile-First Frameless Editorial Headline (when no evidence screenshot image is attached):
  // Zero heavy center box, wide 1620px safe area, 1 clean kicker max, giant 74-106px Newsreader Display!
  if (!hasImage) {
    const intro = enterBlock(currentMs / 1000, 0, 0.34, 24);
    const hlDelay = Number(props.highlightDelayMs ?? 480);
    const hlDur = Number(props.highlightDurationMs ?? 620);
    const hlProgress = clamp01((currentMs - hlDelay) / hlDur);
    const hlColor = props.highlightColor || (th.isLight ? 'rgba(245, 158, 11, 0.26)' : 'rgba(255, 190, 66, 0.20)');

    const isStory = isStoryToneProps(props);
    const rawSourceCandidate =
      props.showTopBadges !== true || props.source === ''
        ? ''
        : props.source || (isStory ? '' : isTurkishProps(props) ? 'KRİTİK NOKTA' : 'KEY POINT');
    const localizedSource = rawSourceCandidate ? smartUpper(localizeLabel(rawSourceCandidate, props)) : '';
    const kickerLabel = isStory && isCorporateBadgeForStory(localizedSource) ? '' : localizedSource;

    const headline = formatNumbersInText(cleanDisplayText(props.headline || props.title || ''), _activeLang);
    const highlightTarget = formatNumbersInText(cleanDisplayText(props.highlightText || ''), _activeLang);

    const padX = 150;
    const maxTextW = WIDTH - padX * 2;
    const wordsCount = headline.split(/\s+/).filter(Boolean).length;
    let fontSize = wordsCount <= 5 && headline.length <= 36 ? 104 : headline.length <= 58 ? 88 : headline.length <= 86 ? 78 : 70;
    ctx.font = fontSpec('display', fontSize, 700);
    let lines = wrapTextLines(headline, maxTextW);
    while (lines.length > 4 && fontSize > 62) {
      fontSize -= 6;
      ctx.font = fontSpec('display', fontSize, 700);
      lines = wrapTextLines(headline, maxTextW);
    }
    lines = lines.slice(0, 4);
    const lineHeight = Math.round(fontSize * 1.24);
    const blockH = lines.length * lineHeight;
    const startY = Math.max(190, HEIGHT / 2 - blockH / 2 - 20) + intro.y;

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Single thin left editorial spine (frameless, clean, mobile-sharp)
    drawRoundedRect(padX - 36, startY - (kickerLabel ? 68 : 16), 8, blockH + (kickerLabel ? 92 : 36), 4);
    ctx.fillStyle = th.accent;
    ctx.fill();

    // At most 1 clean kicker above headline
    if (kickerLabel) {
      ctx.font = fontSpec('mono', 24, 600);
      ctx.fillStyle = th.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(kickerLabel, padX, startY - 46);
    }

    ctx.font = fontSpec('display', fontSize, 700);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const hlSpans = [];
    if (highlightTarget) {
      const contiguous = findContiguousHighlightSpans(ctx, lines, highlightTarget);
      for (const sp of contiguous) {
        const ly = startY + sp.lineIdx * lineHeight;
        hlSpans.push({
          lineIdx: sp.lineIdx,
          sliceText: sp.sliceText,
          hx: padX + sp.xOffset,
          hy: ly + fontSize * 0.12,
          sw: sp.width,
          hh: fontSize * 0.94,
          ulY: ly + fontSize * 1.06,
        });
      }
    }

    for (const sp of hlSpans) {
      drawHighlighterStroke(sp.hx - 8, sp.hy, sp.sw + 16, sp.hh, hlProgress, hlColor, { isLight: th.isLight });
    }

    // V4.3.1: Luminous warm cream/gold text on dark glass highlight + ZERO double underline overlap!
    ctx.fillStyle = th.text;
    const baseHeadFont = fontSpec('display', fontSize, 700);
    const italicHeadFont = fontSpec('display', fontSize, 700, 'italic');
    const hlSpanByLine = new Map(hlSpans.map((sp) => [sp.lineIdx, sp]));
    lines.forEach((line, idx) => {
      const ly = startY + idx * lineHeight;
      const lineSp = hlSpanByLine.get(idx);
      if (!th.isLight && lineSp && lineSp.sliceText) {
        const run = measureItalicHighlightRun(ctx, line, lineSp.sliceText, baseHeadFont, italicHeadFont);
        drawItalicHighlightRun(ctx, run, padX, ly, 'left', baseHeadFont, italicHeadFont, '#FFF6E0');
      } else {
        drawEditorialLine(ctx, line, padX, ly, 'left');
      }
    });

    ctx.restore();
    drawCardFooter(ctx, rc, {
      props,
      th,
      currentMs,
      durationMs,
      contentBottomY: startY + blockH + 28,
      zoneLeft: padX,
      zoneRight: WIDTH - padX,
      zoneBottom: HEIGHT - 58,
      insideCard: false,
    });
    return;
  }

  const alphaIn = easeOutCubic(clamp01(currentMs / 280));
  const cardSpring = easeOutBack(clamp01(currentMs / 580), 1.45);
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const subtleDrift = lerp(1.0, Number(props.subtleZoomTo) || 1.035, progress);

  const angleDeg = Number.isFinite(Number(props.angleDeg)) ? Number(props.angleDeg) : -1.6;
  const angleRad = ((angleDeg + (1 - cardSpring) * -3.5) * Math.PI) / 180;

  const cardW = Number(props.cardWidth) || 1260;
  // V4.3.1: Dynamic height for cream paper card based on real content lines (zero 70% blank paper!)
  const preHeadline = formatNumbersInText(cleanDisplayText(props.headline || props.title || ''), _activeLang);
  const preExcerpt = cleanDisplayText(props.excerpt || props.body || '');
  const preMaxW = cardW - 128;
  const preFontSize = hasImage ? 44 : 58;
  const preLineH = hasImage ? 58 : 76;
  ctx.font = fontSpec('display', preFontSize, 800);
  const preHeadLines = preHeadline ? wrapTextLines(preHeadline, preMaxW) : [];
  ctx.font = fontSpec('body', 28, 500);
  const preBodyLines = preExcerpt ? wrapTextLines(preExcerpt, preMaxW).slice(0, 4) : [];
  const computedPaperH =
    158 +
    (hasImage ? (preHeadline ? 374 : 560) : 0) +
    (preHeadLines.length > 0 ? preHeadLines.length * preLineH + 26 : 0) +
    (preBodyLines.length > 0 ? preBodyLines.length * 42 + 16 : 0) +
    64;
  const cardH = Number(props.cardHeight) || Math.max(340, Math.min(820, Math.round(computedPaperH)));
  const cardX = -cardW / 2;
  const cardY = -cardH / 2;

  const hlDelay = Number(props.highlightDelayMs ?? 620);
  const hlDur = Number(props.highlightDurationMs ?? 680);
  const hlProgress = clamp01((currentMs - hlDelay) / hlDur);
  const hlColor = props.highlightColor || 'rgba(245, 158, 11, 0.26)';

  ctx.save();
  ctx.globalAlpha = alphaIn;
  ctx.translate(WIDTH / 2, HEIGHT / 2 + (1 - cardSpring) * 75);
  ctx.scale((0.88 + 0.12 * cardSpring) * subtleDrift, (0.88 + 0.12 * cardSpring) * subtleDrift);
  ctx.rotate(angleRad);

  // Realistic multi-layered ambient drop shadow under paper card
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 26;
  drawRoundedRect(cardX, cardY, cardW, cardH, 14);
  ctx.fillStyle = '#F2EFE9';
  ctx.fill();
  ctx.restore();

  // Warm paper card body (#F2EFE9) + crisp subtle deckle border
  ctx.save();
  drawRoundedRect(cardX, cardY, cardW, cardH, 14);
  ctx.clip();

  const paperGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  paperGrad.addColorStop(0, '#F5F2EC');
  paperGrad.addColorStop(0.55, '#F2EFE9');
  paperGrad.addColorStop(1, '#E9E4D9');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Subtle notebook / newspaper ruling texture lines
  ctx.strokeStyle = 'rgba(28, 30, 34, 0.045)';
  ctx.lineWidth = 1;
  for (let ly = cardY + 96; ly < cardY + cardH; ly += 36) {
    ctx.beginPath();
    ctx.moveTo(cardX + 36, ly);
    ctx.lineTo(cardX + cardW - 36, ly);
    ctx.stroke();
  }

  // Editorial top ink bar
  ctx.fillStyle = '#181A1F';
  ctx.fillRect(cardX + 64, cardY + 52, cardW - 128, 6);
  ctx.fillRect(cardX + 64, cardY + 62, cardW - 128, 2);

  // Masthead row: deduplicated source + optional date + optional badge (NEVER prints same text 3x!)
  const isStory = isStoryToneProps(props);
  const rawSourceCandidate =
    props.source === ''
      ? ''
      : props.source || (isStory ? '' : isTurkishProps(props) ? 'NOT' : 'EDITORIAL NOTE');
  const localizedSource = rawSourceCandidate ? smartUpper(localizeLabel(rawSourceCandidate, props)) : '';
  const sourceLabel = isStory && isCorporateBadgeForStory(localizedSource) ? '' : localizedSource;
  const rawDate = props.date ? smartUpper(cleanDisplayText(props.date)) : '';
  const dateLabel = rawDate && rawDate !== sourceLabel ? rawDate : '';
  const rawBadge = props.showTopBadges === true && props.badge ? smartUpper(localizeLabel(props.badge, props)) : '';
  const safeBadge = isStory && isCorporateBadgeForStory(rawBadge) ? '' : rawBadge;
  const badgeTxt = safeBadge && safeBadge !== sourceLabel && safeBadge !== dateLabel ? safeBadge : '';

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = fontSpec('mono', 22, 800);
  ctx.fillText(sourceLabel, cardX + 64, cardY + 96);

  let dateW = 0;
  if (dateLabel) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#71717A';
    ctx.font = fontSpec('mono', 21, 700);
    dateW = ctx.measureText(dateLabel).width;
    ctx.fillText(dateLabel, cardX + cardW - 64, cardY + 96);
  }

  if (badgeTxt) {
    ctx.font = fontSpec('mono', 18, 800);
    const bw = ctx.measureText(badgeTxt).width + 26;
    const bx = cardX + cardW - 64 - (dateW > 0 ? dateW + 22 : 0) - bw;
    drawRoundedRect(bx, cardY + 80, bw, 32, 6);
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(badgeTxt, bx + bw / 2, cardY + 97);
  }

  // Thin editorial divider
  ctx.fillStyle = 'rgba(24, 26, 31, 0.16)';
  ctx.fillRect(cardX + 64, cardY + 124, cardW - 128, 1.5);

  let cursorY = cardY + 158;
  let emphasisBox = null;

  // Optional evidence / news clipping image
  if (hasImage) {
    const img = loadedImages.get(props.image);
    const imgBoxX = cardX + 64;
    const imgBoxW = cardW - 128;
    const imgBoxH = props.headline || props.title ? 340 : cardH - 220;

    ctx.save();
    drawRoundedRect(imgBoxX, cursorY, imgBoxW, imgBoxH, 10);
    ctx.clip();
    const scale = Math.max(imgBoxW / img.naturalWidth, imgBoxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, imgBoxX + (imgBoxW - dw) / 2, cursorY + (imgBoxH - dh) / 2, dw, dh);
    ctx.restore();

    drawRoundedRect(imgBoxX, cursorY, imgBoxW, imgBoxH, 10);
    ctx.strokeStyle = 'rgba(24, 26, 31, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // If no headline text, allow highlighter bar directly across a chosen Y band on the document image
    if (!(props.headline || props.title) && hlProgress > 0.01) {
      const bandY = cursorY + imgBoxH * (Number(props.highlightRatioY) || 0.48);
      const bandH = Number(props.highlightHeight) || 46;
      drawHighlighterStroke(imgBoxX + 48, bandY, imgBoxW - 96, bandH, hlProgress, hlColor);
      emphasisBox = { cx: imgBoxX + imgBoxW / 2, cy: bandY + bandH / 2, w: imgBoxW - 60, h: bandH + 40 };
    }

    cursorY += imgBoxH + 34;
  }

  // Headline + Animated Yellow Highlighter Marker Stroke
  const headline = formatNumbersInText(cleanDisplayText(props.headline || props.title || ''), _activeLang);
  const highlightTarget = formatNumbersInText(cleanDisplayText(props.highlightText || ''), _activeLang);
  const maxTextW = cardW - 128;

  if (headline) {
    const fontSize = hasImage ? 44 : 58;
    const lineHeight = hasImage ? 58 : 76;
    ctx.font = fontSpec('display', fontSize, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(headline, maxTextW);
    const hlTargetLower = highlightTarget.toLocaleLowerCase('tr-TR');
    const explicitLineIdx =
      Number.isInteger(props.highlightLine) ? props.highlightLine : null;

    // Pass 1: Draw yellow highlighter UNDER the black ink (exact contiguous word-bounded spans across lines!)
    const hlSpans = [];
    if (hlTargetLower) {
      const contiguous = findContiguousHighlightSpans(ctx, lines, highlightTarget);
      for (const sp of contiguous) {
        const ly = cursorY + sp.lineIdx * lineHeight;
        hlSpans.push({
          hx: cardX + 64 + sp.xOffset,
          hy: ly + fontSize * 0.14,
          sw: sp.width,
          hh: fontSize * 0.94,
          ulY: ly + fontSize * 1.06,
        });
      }
    } else if (explicitLineIdx !== null && lines[explicitLineIdx]) {
      const ly = cursorY + explicitLineIdx * lineHeight;
      hlSpans.push({
        hx: cardX + 64,
        hy: ly + fontSize * 0.14,
        sw: measureEditorialLine(ctx, lines[explicitLineIdx]),
        hh: fontSize * 0.94,
        ulY: ly + fontSize * 1.06,
      });
    }

    for (const sp of hlSpans) {
      drawHighlighterStroke(sp.hx - 4, sp.hy, sp.sw + 8, sp.hh, hlProgress, hlColor, { isLight: true, mode: 'paper_brush' });
      emphasisBox = {
        cx: sp.hx + sp.sw / 2,
        cy: sp.hy + sp.hh / 2,
        w: sp.sw + 58,
        h: sp.hh + 42,
      };
    }

    // Pass 2: Draw sharp dark ink headline text with optical punctuation kerning (V4.3.1: zero overlapping red underline!)
    ctx.fillStyle = '#141518';
    lines.forEach((line, idx) => {
      drawEditorialLine(ctx, line, cardX + 64, cursorY + idx * lineHeight, 'left');
    });

    cursorY += lines.length * lineHeight + 26;
  }

  // Optional excerpt / body copy
  const excerpt = cleanDisplayText(props.excerpt || props.body || '');
  if (excerpt) {
    ctx.font = fontSpec('body', 28, 500);
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const bodyLines = wrapTextLines(excerpt, maxTextW).slice(0, 4);
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, cardX + 64, cursorY + idx * 42);
    });
    cursorY += bodyLines.length * 42 + 12;
  }

  // Animated lower-third footer inside the paper card when generous empty space exists
  drawCardFooter(ctx, rc, {
    props,
    th: getThemePalette(props),
    currentMs,
    durationMs,
    contentBottomY: cursorY,
    zoneLeft: cardX + 80,
    zoneRight: cardX + cardW - 80,
    zoneBottom: cardY + cardH - 28,
    insideCard: true,
  });

  ctx.restore(); // end paper clip

  // Subtle warm gray paper outline (V4.3.1)
  drawRoundedRect(cardX, cardY, cardW, cardH, 14);
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.08)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Translucent archival masking tape strips at top-left & top-right corners
  const drawTape = (tx, ty, rot) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(255, 248, 220, 0.52)';
    ctx.strokeStyle = 'rgba(180, 165, 130, 0.28)';
    ctx.lineWidth = 1;
    ctx.fillRect(-68, -18, 136, 36);
    ctx.strokeRect(-68, -18, 136, 36);
    ctx.restore();
  };
  drawTape(cardX + 95, cardY + 6, -0.32);
  drawTape(cardX + cardW - 95, cardY + 6, 0.28);

  // Optional rough.js red ink circle over the highlighted text (never stray unanchored arrow!)
  if (props.roughEmphasis && emphasisBox) {
    const safeCfg =
      typeof props.roughEmphasis === 'object'
        ? { ...props.roughEmphasis, type: props.roughEmphasis.type === 'arrow' || props.roughEmphasis.type === 'both' ? 'circle' : props.roughEmphasis.type }
        : props.roughEmphasis === 'arrow' || props.roughEmphasis === 'both'
          ? 'circle'
          : props.roughEmphasis;
    drawRoughEmphasis(safeCfg, emphasisBox, currentMs, hlDelay + hlDur * 0.65);
  }

  ctx.restore();
}

/**
 * Template 7: timeline_strip (Editorial Horizontal Timeline — Dynamic endVariant: "goal" | "danger" | "neutral" + Theme)
 */
function drawTimelineStrip(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const defaultNodes = [
    { year: '2018', value: '8.2M', label: 'BASELINE', critical: false },
    { year: '2022', value: '14.5M', label: 'ESCALATION', critical: false },
    { year: '2026', value: '32.0M', label: 'MILESTONE', critical: true },
  ];
  const mappedSteps =
    Array.isArray(props.steps) && props.steps.length >= 2
      ? props.steps.slice(0, 5).map((st) => ({
          year: String(st.date || st.year || ''),
          value: String(st.label || st.value || ''),
          label: String(st.detail || ''),
          critical: Boolean(st.active || st.critical),
        }))
      : null;
  const nodes = (
    mappedSteps ||
    (Array.isArray(props.nodes) && props.nodes.length >= 2 ? props.nodes : defaultNodes)
  ).slice(0, 5);
  const hasExplicitCritical = nodes.some((n) => Boolean(n.critical));
  const rawVariant = String(props.endVariant || 'neutral').trim().toLowerCase();
  const endVariant = rawVariant === 'danger' || rawVariant === 'goal' ? rawVariant : 'neutral';

  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 210);
  const panX = lerp(34, -34, easeOutCubic(progress));

  const titleAlpha = easeOutCubic(clamp01(currentMs / 320));
  const trackLeft = 300;
  const trackRight = WIDTH - 300;
  const trackY = 560;
  const trackSpan = trackRight - trackLeft;
  const lineDurMs = Math.min(2400, Math.max(1100, durationMs * 0.55));
  const lineProgress = easeOutCubic(clamp01((currentMs - 140) / lineDurMs));

  ctx.save();
  ctx.translate(panX, 0);

  if (props.kicker) {
    drawEditorialKicker(props.kicker, th, titleAlpha, 92);
  }

  // Top header pill
  const headerText = String(props.title || `${nodes[0].year} — ${nodes[nodes.length - 1].year}`).trim();
  if (headerText) {
    const headerY = props.kicker ? 168 : 169;
    ctx.save();
    ctx.globalAlpha = titleAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hUpper = smartUpper(headerText);
    const hFont = fitFontSize(hUpper, 1320, 32, 22, 800, 'mono');
    ctx.font = fontSpec('mono', hFont, 800);
    const pillW = Math.min(1400, Math.max(220, ctx.measureText(hUpper).width + 72));
    drawRoundedRect(WIDTH / 2 - pillW / 2, headerY - 30, pillW, 60, 999);
    ctx.fillStyle = th.badgeFill;
    ctx.fill();
    ctx.strokeStyle = th.badgeStroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = th.accent;
    ctx.fillText(hUpper, WIDTH / 2, headerY);
    ctx.restore();
  }

  // Base inactive guide rail
  ctx.save();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trackLeft, trackY);
  ctx.lineTo(trackRight, trackY);
  ctx.stroke();

  // Animated editorial progress rail (only transitions to red when endVariant === 'danger')
  const activeEndX = trackLeft + trackSpan * lineProgress;
  const railGrad = ctx.createLinearGradient(trackLeft, trackY, trackRight, trackY);
  railGrad.addColorStop(0, th.accent);
  railGrad.addColorStop(0.68, th.accent);
  railGrad.addColorStop(
    1,
    endVariant === 'danger' ? th.danger : endVariant === 'goal' ? '#F3C86B' : th.accent
  );
  ctx.strokeStyle = railGrad;
  ctx.lineWidth = 8;
  if (!th.isLight) {
    ctx.shadowColor = endVariant === 'danger' ? 'rgba(217, 56, 41, 0.32)' : 'rgba(229, 169, 60, 0.35)';
    ctx.shadowBlur = 16;
  }
  ctx.beginPath();
  ctx.moveTo(trackLeft, trackY);
  ctx.lineTo(activeEndX, trackY);
  ctx.stroke();
  ctx.restore();

  // Draw staggered timeline nodes
  const stepX = nodes.length > 1 ? trackSpan / (nodes.length - 1) : 0;
  const beatStepMs = Math.min(680, Math.max(380, (durationMs * 0.48) / Math.max(1, nodes.length)));

  nodes.forEach((node, idx) => {
    const nx = trackLeft + stepX * idx;
    const nodeDelay = 280 + idx * beatStepMs;
    const localT = clamp01((currentMs - nodeDelay) / 480);
    const alpha = easeOutCubic(clamp01((currentMs - nodeDelay) / 240));
    const pop = easeOutBack(localT, 1.65);
    if (alpha <= 0.01) return;

    const isEndOrHighlighted = Boolean(node.critical) || (!hasExplicitCritical && idx === nodes.length - 1);
    const isDangerNode = isEndOrHighlighted && endVariant === 'danger';
    const isGoalNode = isEndOrHighlighted && endVariant === 'goal';
    const isNeutralEnd = isEndOrHighlighted && endVariant === 'neutral';

    const nodeColor = isDangerNode ? th.danger : th.accent;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Optional halo on danger or goal end node (never red unless endVariant === 'danger')
    if (isDangerNode) {
      const halo = ctx.createRadialGradient(nx, trackY, 12, nx, trackY, 130 + pulse * 16);
      halo.addColorStop(0, `rgba(217, 56, 41, ${0.32 + pulse * 0.14})`);
      halo.addColorStop(1, 'rgba(217, 56, 41, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(nx, trackY, 146, 0, Math.PI * 2);
      ctx.fill();
    } else if (isGoalNode) {
      const halo = ctx.createRadialGradient(nx, trackY, 12, nx, trackY, 124 + pulse * 14);
      halo.addColorStop(0, `rgba(229, 169, 60, ${0.28 + pulse * 0.12})`);
      halo.addColorStop(1, 'rgba(229, 169, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(nx, trackY, 138, 0, Math.PI * 2);
      ctx.fill();
    }

    // Node ring on timeline axis
    const dotR = (isDangerNode || isGoalNode ? 22 : 16) * (0.4 + 0.6 * pop);
    ctx.beginPath();
    ctx.arc(nx, trackY, dotR + 8, 0, Math.PI * 2);
    ctx.fillStyle = isDangerNode ? 'rgba(217, 56, 41, 0.22)' : 'rgba(229, 169, 60, 0.18)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, trackY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = nodeColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = th.isLight ? '#FAF8F4' : COLORS.paper;
    ctx.stroke();

    // Top badge above end node: ONLY danger shows warning triangle (!); goal shows clean amber target badge; neutral shows none
    if (isDangerNode) {
      drawWarningTriangleIcon(nx, trackY - 240 + (1 - pop) * 20, 74 * (0.8 + 0.2 * pop), pulse, false);
    } else if (isGoalNode) {
      drawTargetIcon(nx, trackY - 236 + (1 - pop) * 20, 72 * (0.8 + 0.2 * pop), pulse, th.accent);
    }

    // Year / milestone label above node
    const yearY = trackY - 118 + (1 - pop) * 26;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isDangerNode ? th.dangerBright : isGoalNode ? th.accent : th.text;
    const yearStr = String(node.year || '');
    const maxYearW = Math.max(170, stepX * 0.85);
    const yearFont = fitFontSize(yearStr, maxYearW, isDangerNode || isGoalNode ? 76 : 62, 32, 800, 'mono');
    ctx.font = fontSpec('mono', yearFont, 800);
    if ((isDangerNode || isGoalNode) && !th.isLight) {
      ctx.shadowColor = isDangerNode ? 'rgba(217, 56, 41, 0.45)' : 'rgba(229, 169, 60, 0.40)';
      ctx.shadowBlur = 22;
    }
    const yearW = ctx.measureText(yearStr).width;
    ctx.fillText(yearStr, nx, yearY);
    ctx.shadowBlur = 0;

    // Metric card below node
    const cardW = Math.min(340, Math.max(210, stepX * 0.80));
    const cardH = node.label ? 156 : 112;
    const cardY = trackY + 72 + (1 - pop) * 32;

    ctx.save();
    ctx.translate(nx, cardY + cardH / 2);
    ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);
    ctx.translate(-nx, -(cardY + cardH / 2));

    drawRoundedRect(nx - cardW / 2, cardY, cardW, cardH, 18);
    if (isDangerNode) {
      ctx.fillStyle = th.isLight ? 'rgba(201, 42, 30, 0.08)' : 'rgba(34, 15, 17, 0.94)';
      ctx.strokeStyle = th.danger;
      ctx.lineWidth = 3;
    } else if (isGoalNode) {
      ctx.fillStyle = th.isLight ? 'rgba(196, 129, 18, 0.10)' : 'rgba(34, 28, 16, 0.94)';
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 3;
    } else {
      ctx.fillStyle = th.cardFill;
      ctx.strokeStyle = isNeutralEnd ? th.accent : th.cardBorder;
      ctx.lineWidth = isNeutralEnd ? 2.5 : 2;
    }
    ctx.fill();
    ctx.stroke();

    const valStr = String(node.value || '');
    const valFont = fitFontSize(valStr, cardW - 28, isDangerNode || isGoalNode ? 48 : 40, 22, 800, 'body');
    ctx.fillStyle = isDangerNode ? (th.isLight ? th.danger : COLORS.paper) : th.accent;
    ctx.font = fontSpec('body', valFont, 800);
    ctx.fillText(valStr, nx, cardY + (node.label ? 58 : cardH / 2));

    if (node.label) {
      const detStr = smartUpper(node.label);
      const detFont = fitFontSize(detStr, cardW - 28, 21, 14, 700, 'body');
      ctx.fillStyle = isDangerNode ? (th.isLight ? th.danger : '#FCA5A5') : isGoalNode ? (th.isLight ? '#8A5A0A' : '#F6D78B') : th.muted;
      ctx.font = fontSpec('body', detFont, 700);
      ctx.fillText(detStr, nx, cardY + 114);
    }
    ctx.restore();

    // Rough.js hand-drawn emphasis circle around end node (color matches endVariant!)
    if (isEndOrHighlighted && props.roughEmphasis !== false) {
      const defaultRoughColor = isDangerNode ? th.danger : th.accent;
      const roughCfg =
        typeof props.roughEmphasis === 'object' && props.roughEmphasis
          ? { ...props.roughEmphasis, color: isDangerNode ? props.roughEmphasis.color || th.danger : defaultRoughColor }
          : { type: 'circle', color: defaultRoughColor, arrowFrom: 'top_left' };
      drawRoughEmphasis(
        roughCfg,
        { cx: nx, cy: yearY - 2, w: Math.max(220, yearW + 84), h: 126 },
        currentMs,
        nodeDelay + 360
      );
    }

    ctx.restore();
  });

  ctx.restore();
}

/**
 * Template 8: broll_placeholder (Clean Dark Matte Editorial Base Canvas for CapCut Overlays)
 * Renders a subtle slow-drifting ambient light sweep & dark vignette over #121316 so CapCut
 * editors can drop B-roll or memes on upper tracks with zero jarring black cuts.
 */
function drawBrollPlaceholder(props, currentMs, durationMs) {
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const wave = props?.seamlessLoop ? 0.5 - 0.5 * Math.cos(progress * Math.PI * 2) : progress;
  const sweepX = lerp(WIDTH * 0.38, WIDTH * 0.62, wave);
  const sweepY = lerp(HEIGHT * 0.45, HEIGHT * 0.55, wave);

  ctx.save();
  // Soft warm ambient documentary sheen moving slowly across matte anthracite
  const ambient = ctx.createRadialGradient(sweepX, sweepY, 40, sweepX, sweepY, 760);
  ambient.addColorStop(0, 'rgba(229, 169, 60, 0.055)');
  ambient.addColorStop(0.55, 'rgba(242, 239, 233, 0.018)');
  ambient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle dark outer vignette for cinematic depth
  const vig = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 340, WIDTH / 2, HEIGHT / 2, 1180);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
}

/**
 * Helper: fits a single line of text within maxWidth using the exact 3-role typography family & weight.
 */
function fitFontSize(text, maxWidth, baseSize, minSize = 20, weight = 700, role = 'body', style = '') {
  let size = baseSize;
  const str = String(text || '');
  while (size > minSize) {
    ctx.font = fontSpec(role, size, weight, style);
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

/**
 * Helper: draws a clean centered editorial title pill / header at top of canvas (Display role: Newsreader).
 */
function drawEditorialHeader(title, th, alpha = 1, yPos = 148) {
  const txt = String(title || '').trim();
  if (!txt) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fSize = fitFontSize(txt, 1360, 50, 30, 700, 'display');
  ctx.font = fontSpec('display', fSize, 700);
  ctx.fillStyle = th.text;
  ctx.fillText(txt, WIDTH / 2, yPos);
  drawRoundedRect(WIDTH / 2 - 72, yPos + 42, 144, 5, 3);
  ctx.fillStyle = th.accent;
  ctx.fill();
  ctx.restore();
}

/**
 * Helper: draws a hand-drawn Rough.js checkmark (✓) centered at (cx, cy).
 */
function drawRoughCheckmark(cx, cy, size, color, progress = 1, seed = 11) {
  const p = easeOutCubic(clamp01(progress));
  if (p <= 0.01) return;
  const x1 = cx - size * 0.42;
  const y1 = cy + size * 0.04;
  const xm = cx - size * 0.08;
  const ym = cy + size * 0.36;
  const x2 = cx + size * 0.46;
  const y2 = cy - size * 0.34;
  const p1 = clamp01(p / 0.42);
  const p2 = clamp01((p - 0.38) / 0.62);

  ctx.save();
  if (rc) {
    rc.line(x1, y1, lerp(x1, xm, p1), lerp(y1, ym, p1), { stroke: color, strokeWidth: 5.5, roughness: 1.2, seed });
    if (p2 > 0.02) {
      rc.line(xm, ym, lerp(xm, x2, p2), lerp(ym, y2, p2), { stroke: color, strokeWidth: 5.5, roughness: 1.2, seed: seed + 3 });
    }
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(lerp(x1, xm, p1), lerp(y1, ym, p1));
    if (p2 > 0.02) ctx.lineTo(lerp(xm, x2, p2), lerp(ym, y2, p2));
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Helper: draws a hand-drawn Rough.js cross (✗) centered at (cx, cy).
 */
function drawRoughCross(cx, cy, size, color, progress = 1, seed = 21) {
  const p = easeOutCubic(clamp01(progress));
  if (p <= 0.01) return;
  const r = size * 0.38;
  const p1 = clamp01(p / 0.5);
  const p2 = clamp01((p - 0.42) / 0.58);

  ctx.save();
  if (rc) {
    rc.line(cx - r, cy - r, lerp(cx - r, cx + r, p1), lerp(cy - r, cy + r, p1), {
      stroke: color,
      strokeWidth: 5.5,
      roughness: 1.3,
      seed,
    });
    if (p2 > 0.02) {
      rc.line(cx + r, cy - r, lerp(cx + r, cx - r, p2), lerp(cy - r, cy + r, p2), {
        stroke: color,
        strokeWidth: 5.5,
        roughness: 1.3,
        seed: seed + 5,
      });
    }
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(lerp(cx - r, cx + r, p1), lerp(cy - r, cy + r, p1));
    if (p2 > 0.02) {
      ctx.moveTo(cx + r, cy - r);
      ctx.lineTo(lerp(cx + r, cx - r, p2), lerp(cy - r, cy + r, p2));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Template 9: stat_grid (Multi-Metric Editorial Cards — 2, 3, or 4 Heterogeneous Units)
 * Props: { title, items: [{ label, value, prefix, suffix, decimals, highlight }], theme, accentStyle }
 */
function drawStatGrid(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const defaultItems = [
    { label: 'FOLLOWERS', value: 55, prefix: '', suffix: '', decimals: 0, highlight: false },
    { label: 'FUND RAISED', value: 0, prefix: '$', suffix: '', decimals: 0, highlight: true },
    { label: 'DEADLINE', value: 30, prefix: '', suffix: 'D', decimals: 0, highlight: false },
  ];
  const items = (Array.isArray(props.items) && props.items.length >= 2 ? props.items : defaultItems).slice(0, 4);
  const introAlpha = easeOutCubic(clamp01(currentMs / 320));
  const accentStyle = props.accentStyle || 'hand_circle';

  drawEditorialHeader(props.title || '', th, introAlpha, 152);

  const count = items.length;
  const hasTitle = Boolean(String(props.title || '').trim());
  const is2x2 = count === 4;

  const cards = [];
  if (is2x2) {
    const cardW = 690;
    const cardH = 300;
    const gapX = 56;
    const gapY = 44;
    const totalW = cardW * 2 + gapX;
    const totalH = cardH * 2 + gapY;
    const startX = (WIDTH - totalW) / 2;
    const startY = (hasTitle ? 250 : 190) + Math.max(0, (HEIGHT - (hasTitle ? 340 : 280) - totalH) / 2);
    items.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      cards.push({ it, idx, x: startX + col * (cardW + gapX), y: startY + row * (cardH + gapY), w: cardW, h: cardH });
    });
  } else {
    const gap = count === 2 ? 72 : 48;
    const cardW = count === 2 ? 660 : 475;
    const cardH = 470;
    const totalW = count * cardW + (count - 1) * gap;
    const startX = (WIDTH - totalW) / 2;
    const startY = hasTitle ? 315 : (HEIGHT - cardH) / 2;
    items.forEach((it, idx) => {
      cards.push({ it, idx, x: startX + idx * (cardW + gap), y: startY, w: cardW, h: cardH });
    });
  }

  cards.forEach(({ it, idx, x, y, w, h }) => {
    const delayMs = 140 + idx * 180;
    const localT = clamp01((currentMs - delayMs) / 520);
    const alpha = easeOutCubic(clamp01((currentMs - delayMs) / 240));
    if (alpha <= 0.01) return;

    const spring = easeSpring(localT, 1.2);
    const isHl = Boolean(it.highlight);
    const dy = (1 - spring) * 52;
    const sc = 0.88 + 0.12 * spring;
    const cx = x + w / 2;
    const cy = y + dy + h / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);

    drawEditorialCardSurface(x, y + dy, w, h, 24, th, {
      borderColor: isHl ? th.accent : undefined,
      accentVariant: isHl ? 'amber' : 'none',
      borderWidth: isHl ? 2.1 : 1.25,
    });

    drawRoundedRect(x + 38, y + dy + 32, isHl ? 116 : 64, 7, 4);
    ctx.fillStyle = isHl ? th.accent : th.muted;
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('mono', 20, 700);
    ctx.fillText(`0${idx + 1}`, x + w - 38, y + dy + 36);

    const rawVal = it.value;
    const parsedNum = typeof rawVal === 'number' ? rawVal : Number(String(rawVal ?? '').replace(/,/g, ''));
    const isNumeric = rawVal !== '' && rawVal !== null && rawVal !== undefined && Number.isFinite(parsedNum);
    let displayStr = String(rawVal ?? '');
    if (isNumeric) {
      const countP = parsedNum === 0 ? 1 : easeOutExpo(clamp01((currentMs - delayMs) / Math.min(1300, durationMs * 0.45)));
      const dec =
        it.decimals !== undefined && it.decimals !== null && it.decimals !== ''
          ? Math.max(0, Math.min(4, Number(it.decimals) || 0))
          : Number.isInteger(parsedNum)
            ? 0
            : 1;
      const shownNum = parsedNum === 0 ? 0 : parsedNum * countP;
      displayStr = formatMetricNumber(shownNum, {
        prefix: it.prefix || '',
        suffix: it.suffix || '',
        decimals: dec,
        useCommas: true,
      });
    } else {
      displayStr = `${it.prefix || ''}${displayStr}${it.suffix || ''}`.trim();
    }

    const hasOvalEmphasis = isHl && props.roughEmphasis !== false && accentStyle === 'hand_circle';
    const valBaseSize = is2x2 ? 90 : count === 2 ? (hasOvalEmphasis ? 96 : 118) : 96;
    const valMaxW = hasOvalEmphasis ? w - 156 : w - 76;
    const valFontSize = fitFontSize(displayStr, valMaxW, valBaseSize, 40, 800, 'mono');
    const valY = y + dy + (is2x2 ? h * 0.47 : h * 0.48);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHl ? th.accent : th.text;
    ctx.font = fontSpec('mono', valFontSize, 800);
    if (isHl && !th.isLight) {
      ctx.shadowColor = 'rgba(255, 190, 66, 0.30)';
      ctx.shadowBlur = 22;
    }
    const valW = isNumeric
      ? drawTabularNumber(displayStr, cx, valY)
      : (ctx.fillText(displayStr, cx, valY), ctx.measureText(displayStr).width);
    clearShadow();

    const lblText = String(it.label || '').trim().toLocaleUpperCase('tr-TR');
    if (lblText) {
      const lblSize = fitFontSize(lblText, w - 72, is2x2 ? 26 : 30, 18, 700, 'body');
      ctx.fillStyle = isHl ? th.text : th.muted;
      ctx.font = fontSpec('body', lblSize, 700);
      ctx.fillText(lblText, cx, y + dy + h - (is2x2 ? 56 : 82));
    }

    if (isHl && props.roughEmphasis !== false) {
      drawEditorialAccent(
        accentStyle,
        { cx, cy: valY, w: Math.min(w - 58, Math.max(220, valW + 108)), h: valFontSize + 92 },
        currentMs,
        delayMs + 520,
        { color: th.danger, seed: 42 + idx * 9, isLight: th.isLight }
      );
    }

    ctx.restore();
  });
}

/**
 * Template 10: progress_meter (Goal / Budget / Challenge Progress Bar — Zero Fake Countdown)
 * Props: { title, current, target, prefix, suffix, subtitle, milestones: [{ label, position }], theme, accentStyle }
 */
function drawProgressMeter(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 320));
  const cardSpring = easeSpring(clamp01(currentMs / 540), 1.15);

  const isTrPm = isTurkishProps(props);
  const currentVal = Math.max(0, Number(props.current) || 0);
  const targetVal = Math.max(1, Number(props.target) || 10000);
  const pmCtx = `${props.title || ''} ${props.subtitle || ''} ${props.suffix || ''}`;
  const isTlCtx = /\b(tl|lira)\b|₺/iu.test(pmCtx) || (isTrPm && props.prefix === '$' && !/dolar|usd|\$/i.test(props.subtitle || ''));
  let prefix = props.prefix !== undefined && props.prefix !== null ? String(props.prefix) : (isTrPm ? '' : '$');
  let suffix = String(props.suffix || '');
  if (isTrPm && prefix === '$' && (isTlCtx || /\btl\b/i.test(suffix))) {
    prefix = '';
    if (!suffix) suffix = ' TL';
  }
  const rawRatio = clamp01(currentVal / targetVal);
  const isZero = currentVal === 0;
  const fillAnim = isZero ? 0 : easeSpring(clamp01((currentMs - 260) / Math.min(1400, durationMs * 0.52)), 1.05);
  const shownCurrent = isZero
    ? 0
    : Math.round(currentVal * easeOutExpo(clamp01((currentMs - 140) / Math.min(1300, durationMs * 0.48))));
  const shownPct = isZero
    ? 0
    : Math.round(rawRatio * 100 * easeOutCubic(clamp01((currentMs - 200) / Math.min(1300, durationMs * 0.48))));

  const pmTitle = localizeLabel(props.title || (isTrPm ? 'HEDEF İLERLEME' : 'FUND PROGRESS'), props);
  drawEditorialHeader(pmTitle, th, introAlpha, 160);

  const panelW = 1480;
  const panelH = 560;
  const panelX = (WIDTH - panelW) / 2;
  const panelY = 265 + (1 - cardSpring) * 40;

  ctx.save();
  ctx.globalAlpha = introAlpha;

  ctx.save();
  applyCardShadow(th);
  drawRoundedRect(panelX, panelY, panelW, panelH, 28);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  ctx.lineWidth = 2;
  ctx.strokeStyle = th.cardBorder;
  ctx.stroke();
  ctx.restore();

  const curStr = formatMetricNumber(shownCurrent, { prefix, suffix, decimals: 0 });
  const tgtStr = formatMetricNumber(targetVal, { prefix, suffix, decimals: 0 });
  const readoutY = panelY + 135;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = fontSpec('mono', 104, 800);
  const curW = ctx.measureText(curStr).width;
  const slashStr = ` / ${tgtStr}`;

  const readoutLeft = panelX + 86;
  ctx.fillStyle = isZero ? th.dangerBright : th.accent;
  ctx.font = fontSpec('mono', 104, 800);
  const curPop = isZero ? 0.84 + 0.16 * easeOutBack(clamp01((currentMs - 40) / 520), 1.45) : 1;
  ctx.save();
  ctx.translate(readoutLeft + curW / 2, readoutY);
  ctx.scale(curPop, curPop);
  drawTabularNumber(curStr, 0, 0);
  ctx.restore();

  ctx.fillStyle = th.muted;
  ctx.font = fontSpec('mono', 58, 700);
  ctx.textAlign = 'left';
  ctx.fillText(slashStr, readoutLeft + curW + 34, readoutY + 12);

  const pctLabel = `${shownPct}%`;
  ctx.font = fontSpec('mono', 36, 800);
  const pillW = Math.max(132, ctx.measureText(pctLabel).width + 54);
  const pillX = panelX + panelW - 86 - pillW;
  const pillY = readoutY - 34;
  drawRoundedRect(pillX, pillY, pillW, 68, 999);
  ctx.fillStyle = isZero ? 'rgba(217, 56, 41, 0.14)' : th.badgeFill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isZero ? th.danger : th.accent;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = isZero ? th.dangerBright : th.accent;
  ctx.fillText(pctLabel, pillX + pillW / 2, readoutY + 2);

  const trackX = panelX + 86;
  const trackW = panelW - 172;
  const trackY = panelY + 275;
  const trackH = 74;

  drawRoundedRect(trackX, trackY, trackW, trackH, 16);
  ctx.fillStyle = th.barTrack;
  ctx.fill();

  if (rc) {
    rc.rectangle(trackX, trackY, trackW, trackH, {
      stroke: th.isLight ? 'rgba(20,21,24,0.35)' : 'rgba(242,239,233,0.32)',
      strokeWidth: 2.8,
      roughness: 1.2,
      seed: 31,
    });
  } else {
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  if (!isZero) {
    const fillW = Math.max(24, Math.min(trackW, trackW * rawRatio * fillAnim));
    const fillGrad = ctx.createLinearGradient(trackX, trackY, trackX + fillW, trackY);
    fillGrad.addColorStop(0, th.accent);
    fillGrad.addColorStop(1, '#F3C86B');
    drawRoundedRect(trackX + 4, trackY + 4, Math.max(18, fillW - 8), trackH - 8, 12);
    ctx.fillStyle = fillGrad;
    ctx.fill();
    if (rc && fillW > 28) {
      rc.rectangle(trackX + 6, trackY + 6, Math.max(16, fillW - 12), trackH - 12, {
        fill: th.isLight ? 'rgba(20, 21, 24, 0.14)' : 'rgba(255, 250, 235, 0.22)',
        fillStyle: 'hachure',
        hachureAngle: -45,
        hachureGap: 14,
        fillWeight: 1.5,
        stroke: 'transparent',
        roughness: 1.1,
        seed: _activeSceneSeed + 19,
      });
    }
  } else {
    const markerP = easeOutBack(clamp01((currentMs - 260) / 500), 1.5);
    const pinX = trackX + 12;
    drawRoundedRect(pinX - 5, trackY - 12, 10, trackH + 24, 5);
    ctx.fillStyle = th.danger;
    ctx.fill();

    ctx.save();
    ctx.translate(pinX + 62, trackY - 38);
    ctx.scale(0.8 + 0.2 * markerP, 0.8 + 0.2 * markerP);
    drawRoundedRect(-62, -20, 124, 38, 8);
    ctx.fillStyle = th.danger;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = fontSpec('mono', 18, 800);
    ctx.textAlign = 'center';
    ctx.fillText('START · 0%', 0, 1);
    ctx.restore();
  }

  const flagX = trackX + trackW;
  const flagPop = easeSpring(clamp01((currentMs - 340) / 520), 1.3);
  ctx.save();
  ctx.translate(flagX, trackY - 32);
  ctx.scale(0.8 + 0.2 * flagPop, 0.8 + 0.2 * flagPop);
  ctx.strokeStyle = th.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.fillStyle = th.accent;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(-42, -20);
  ctx.lineTo(0, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const milestones = Array.isArray(props.milestones) ? props.milestones.slice(0, 4) : [];
  milestones.forEach((ms) => {
    const rawPos = Number(ms.position);
    if (!Number.isFinite(rawPos)) return;
    const ratio = rawPos > 1 ? clamp01(rawPos / 100) : clamp01(rawPos);
    const mx = trackX + trackW * ratio;
    ctx.strokeStyle = th.muted;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(mx, trackY + trackH + 4);
    ctx.lineTo(mx, trackY + trackH + 34);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('mono', 20, 700);
    ctx.fillText(String(ms.label || `${Math.round(ratio * 100)}%`), mx, trackY + trackH + 54);
  });

  if (props.subtitle) {
    ctx.textAlign = 'center';
    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('body', 30, 600);
    ctx.fillText(String(props.subtitle), WIDTH / 2, panelY + panelH - 66);
  }

  if (props.roughEmphasis !== false) {
    drawEditorialAccent(
      props.accentStyle || 'hand_circle',
      { cx: readoutLeft + curW / 2, cy: readoutY, w: Math.max(168, curW + 58), h: 128 },
      currentMs,
      620,
      { color: isZero ? th.danger : th.accent, seed: 55 }
    );
  }

  ctx.restore();
}

/**
 * Template 11: versus_split (Concept / Strategy Comparison — "X vs Y", Topic-Agnostic)
 * Props: { title, left: { heading, points: [string], tone }, right: { heading, points: [string], tone }, theme, accentStyle }
 */
function drawVersusSplit(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 300));
  const dividerP = easeOutCubic(clamp01((currentMs - 140) / 520));
  const vsPop = easeSpring(clamp01((currentMs - 300) / 480), 1.6);

  const isTrVs = isTurkishProps(props);
  const rawLeft = props.left || { heading: isTrVs ? 'ESKİ YÖNTEM' : 'OLD WAY', points: ['Take A Loan', 'Beg Sponsors'], tone: 'negative' };
  const rawRight = props.right || { heading: isTrVs ? 'YENİ YÖNTEM' : 'NEW WAY', points: ['AI Tools', 'Small Web Apps'], tone: 'positive' };
  const left = { ...rawLeft, heading: localizeLabel(rawLeft.heading || (isTrVs ? 'SEÇENEK A' : 'OPTION A'), props) };
  const right = { ...rawRight, heading: localizeLabel(rawRight.heading || (isTrVs ? 'SEÇENEK B' : 'OPTION B'), props) };
  const vsTitle = localizeLabel(props.title || '', props);

  drawEditorialHeader(vsTitle, th, introAlpha, 138);

  const hasTitle = Boolean(String(vsTitle || '').trim());
  const cardW = 735;
  const cardH = hasTitle ? 650 : 710;
  const cardY = hasTitle ? 245 : 185;
  const gap = 110;
  const leftX = WIDTH / 2 - gap / 2 - cardW;
  const rightX = WIDTH / 2 + gap / 2;

  const toneColor = (tone) => {
    const t = String(tone || 'neutral').toLowerCase();
    if (t === 'negative') return th.danger;
    if (t === 'positive') return th.isLight ? '#1F8A55' : '#34D399';
    return th.accent;
  };

  const drawColumn = (side, x, dir, baseDelay) => {
    const localT = clamp01((currentMs - baseDelay) / 520);
    const alpha = easeOutCubic(clamp01((currentMs - baseDelay) / 260));
    if (alpha <= 0.01) return;
    const spring = easeSpring(localT, 1.15);
    const color = toneColor(side.tone);
    const toneNorm = String(side.tone || 'neutral').toLowerCase();
    const cx = x + (1 - spring) * 58 * dir;

    ctx.save();
    ctx.globalAlpha = alpha;

    drawEditorialCardSurface(cx, cardY, cardW, cardH, 26, th, {
      borderColor: toneNorm === 'neutral' ? undefined : color,
      accentVariant: toneNorm === 'negative' ? 'danger' : toneNorm === 'neutral' ? 'none' : undefined,
      borderWidth: toneNorm === 'neutral' ? 1.25 : 2.1,
    });

    drawRoundedRect(cx + 46, cardY + 40, 118, 8, 4);
    ctx.fillStyle = color;
    ctx.fill();

    const badgeLabel = isTrVs
      ? (toneNorm === 'negative' ? 'RİSKLİ' : toneNorm === 'positive' ? 'SEÇİLEN' : 'SEÇENEK')
      : (toneNorm === 'negative' ? 'AVOID' : toneNorm === 'positive' ? 'CHOSEN' : 'OPTION');
    ctx.font = fontSpec('mono', 18, 800);
    const bw = ctx.measureText(badgeLabel).width + 32;
    drawRoundedRect(cx + cardW - 46 - bw, cardY + 30, bw, 32, 999);
    ctx.fillStyle =
      toneNorm === 'negative'
        ? 'rgba(217,56,41,0.16)'
        : toneNorm === 'positive'
          ? 'rgba(52,211,153,0.16)'
          : th.badgeFill;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(badgeLabel, cx + cardW - 46 - bw / 2, cardY + 47);

    const heading = String(side.heading || '').trim().toLocaleUpperCase('tr-TR');
    const hSize = fitFontSize(heading, cardW - 92, 50, 28, 800, 'display');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    ctx.font = fontSpec('display', hSize, 800);
    ctx.fillText(heading, cx + 46, cardY + 124);

    ctx.fillStyle = th.cardBorder;
    ctx.fillRect(cx + 46, cardY + 174, cardW - 92, 2);

    const pts = (Array.isArray(side.points) ? side.points : []).filter(Boolean).slice(0, 4);
    const rowStep = Math.min(126, (cardH - 220) / Math.max(1, pts.length));
    pts.forEach((pt, pi) => {
      const ptDelay = baseDelay + 280 + pi * 230;
      const ptT = clamp01((currentMs - ptDelay) / 420);
      const ptAlpha = easeOutCubic(clamp01((currentMs - ptDelay) / 220));
      if (ptAlpha <= 0.01) return;
      const ptSpring = easeSpring(ptT, 1.2);
      const py = cardY + 236 + pi * rowStep;
      const px = cx + 46 + (1 - ptSpring) * 24 * dir;

      ctx.save();
      ctx.globalAlpha = alpha * ptAlpha;

      const iconCx = px + 26;
      ctx.beginPath();
      ctx.arc(iconCx, py, 24, 0, Math.PI * 2);
      ctx.fillStyle =
        toneNorm === 'negative'
          ? 'rgba(217,56,41,0.14)'
          : toneNorm === 'positive'
            ? 'rgba(52,211,153,0.15)'
            : th.badgeFill;
      ctx.fill();

      const markP = clamp01((currentMs - (ptDelay + 120)) / 320);
      if (toneNorm === 'negative') {
        drawRoughCross(iconCx, py, 26, color, markP, 30 + pi * 7);
      } else if (toneNorm === 'positive') {
        drawRoughCheckmark(iconCx, py, 28, color, markP, 60 + pi * 7);
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(iconCx, py, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      const ptText = String(pt).trim();
      const ptFontSize = fitFontSize(ptText, cardW - 160, 36, 22, 700, 'body');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.text;
      ctx.font = fontSpec('body', ptFontSize, 700);
      ctx.fillText(ptText, px + 72, py + 1);
      ctx.restore();
    });

    ctx.restore();
  };

  drawColumn(left, leftX, -1, 60);
  drawColumn(right, rightX, 1, 280);

  if (dividerP > 0.02) {
    const midX = WIDTH / 2;
    const topY = cardY + 24;
    const botY = cardY + cardH - 24;
    const curBot = lerp(topY, botY, dividerP);
    ctx.save();
    if (rc) {
      rc.line(midX, topY, midX, curBot, {
        stroke: th.isLight ? 'rgba(20,21,24,0.34)' : 'rgba(242,239,233,0.30)',
        strokeWidth: 3.5,
        roughness: 1.8,
        seed: 88,
      });
    } else {
      ctx.strokeStyle = th.cardBorder;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(midX, topY);
      ctx.lineTo(midX, curBot);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (vsPop > 0.02) {
    ctx.save();
    ctx.translate(WIDTH / 2, cardY + cardH / 2);
    ctx.scale(0.45 + 0.55 * vsPop, 0.45 + 0.55 * vsPop);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fillStyle = th.bgOuter;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = th.accent;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.accent;
    ctx.font = fontSpec('mono', 30, 800);
    ctx.fillText('VS', 0, 2);
    ctx.restore();
  }
}

/**
 * Template 12: checklist_card (Rules / Step-by-Step Plan Card with Rough.js Ticks & Strikethroughs)
 * Props: { title, subtitle, items: [{ text, status: "check"|"cross"|"pending" }], theme, accentStyle }
 */
function drawChecklistCard(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 300));
  const cardSpring = easeSpring(clamp01(currentMs / 540), 1.15);

  const defaultItems = [
    { text: 'No Bank Loans', status: 'cross' },
    { text: 'No Begging Sponsors', status: 'cross' },
    { text: 'Every Dollar Public', status: 'check' },
  ];
  const items = (Array.isArray(props.items) && props.items.length > 0 ? props.items : defaultItems).slice(0, 5);

  const cardW = 1220;
  const headerH = props.subtitle ? 195 : 155;
  const rowH = items.length >= 5 ? 96 : items.length === 4 ? 112 : 126;
  const cardH = Math.min(820, headerH + items.length * rowH + 64);
  const cardX = (WIDTH - cardW) / 2;
  const cardY = (HEIGHT - cardH) / 2 + (1 - cardSpring) * 48;

  ctx.save();
  ctx.globalAlpha = introAlpha;

  ctx.save();
  applyCardShadow(th);
  drawRoundedRect(cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  ctx.lineWidth = 2;
  ctx.strokeStyle = th.cardBorder;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = th.accent;
  ctx.fillRect(cardX + 64, cardY + 42, cardW - 128, 6);
  ctx.fillStyle = th.cardBorder;
  ctx.fillRect(cardX + 64, cardY + 54, cardW - 128, 2);

  const titleText = String(props.title || 'THE RULES').trim().toLocaleUpperCase('tr-TR');
  const titleSize = fitFontSize(titleText, cardW - 140, 48, 28, 800, 'display');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = th.text;
  ctx.font = fontSpec('display', titleSize, 800);
  ctx.fillText(titleText, cardX + 64, cardY + 106);

  if (props.subtitle) {
    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('body', 24, 600);
    ctx.fillText(String(props.subtitle), cardX + 64, cardY + 154);
  }

  const beatStepMs = Math.min(620, Math.max(260, (durationMs * 0.56) / Math.max(1, items.length)));
  const okColor = th.isLight ? '#1F8A55' : '#34D399';

  items.forEach((item, idx) => {
    const delayMs = 260 + idx * beatStepMs;
    const localT = clamp01((currentMs - delayMs) / 420);
    const alpha = easeOutCubic(clamp01((currentMs - delayMs) / 220));
    if (alpha <= 0.01) return;
    const spring = easeSpring(localT, 1.2);
    const status = String(item.status || 'check').toLowerCase();
    const ry = cardY + headerH + idx * rowH + rowH / 2;
    const rx = cardX + 64 + (1 - spring) * 32;

    ctx.save();
    ctx.globalAlpha = introAlpha * alpha;

    if (idx > 0) {
      ctx.fillStyle = th.cardBorder;
      ctx.fillRect(cardX + 64, ry - rowH / 2, cardW - 128, 1.5);
    }

    const boxSize = 44;
    const boxX = rx;
    const boxY = ry - boxSize / 2;
    if (rc) {
      rc.rectangle(boxX, boxY, boxSize, boxSize, {
        stroke: status === 'cross' ? th.danger : status === 'check' ? okColor : th.accent,
        strokeWidth: 3,
        roughness: 1.3,
        seed: 101 + idx * 11,
      });
    } else {
      ctx.strokeStyle = status === 'cross' ? th.danger : status === 'check' ? okColor : th.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(boxX, boxY, boxSize, boxSize);
    }

    const markP = clamp01((currentMs - (delayMs + 160)) / 360);
    if (status === 'check') {
      drawRoughCheckmark(boxX + boxSize / 2, ry, 38, okColor, markP, 200 + idx * 7);
    } else if (status === 'cross') {
      drawRoughCross(boxX + boxSize / 2, ry, 34, th.danger, markP, 300 + idx * 7);
    } else {
      ctx.fillStyle = th.accent;
      ctx.beginPath();
      ctx.arc(boxX + boxSize / 2, ry, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    const itemText = String(item.text || '').trim();
    const fontSize = fitFontSize(itemText, cardW - 220, 42, 24, 800, 'body');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = status === 'cross' ? th.muted : th.text;
    ctx.font = fontSpec('body', fontSize, 800);
    const textX = rx + boxSize + 30;
    const textW = ctx.measureText(itemText).width;
    ctx.fillText(itemText, textX, ry + 2);

    if (status === 'cross' && markP > 0.15) {
      const strikeP = easeOutCubic(clamp01((markP - 0.15) / 0.85));
      const sx2 = textX + (textW + 12) * strikeP;
      if (rc) {
        rc.line(textX - 6, ry + 2, sx2, ry - 2, {
          stroke: th.danger,
          strokeWidth: 4.5,
          roughness: 1.6,
          seed: 400 + idx * 5,
        });
      } else {
        ctx.strokeStyle = th.danger;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(textX - 6, ry + 2);
        ctx.lineTo(sx2, ry - 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  });

  ctx.restore();
}

/**
 * Template 13: line_chart (Editorial Trend / Inflection Curve with Rough.js Callout)
 * Props: { title, points: [{ label, value }], prefix, suffix, decimals, highlightIndex, highlightLabel, lineColor, theme, accentStyle }
 */
function drawLineChart(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 320));
  const defaultPts = [
    { label: 'DAY 1', value: 0 },
    { label: 'DAY 10', value: 1200 },
    { label: 'DAY 20', value: 4800 },
    { label: 'DAY 30', value: 10000 },
  ];
  const points = (Array.isArray(props.points) && props.points.length >= 2 ? props.points : defaultPts).slice(0, 8);
  const lineColor = props.lineColor || th.accent;
  const { prefix, suffix } = resolveUnitAffixes(props);
  const allInts = points.every((pt) => Number.isInteger(Number(pt.value) || 0));
  const decimals =
    props.decimals !== undefined && props.decimals !== null && props.decimals !== ''
      ? Math.max(0, Math.min(4, Number(props.decimals) || 0))
      : allInts
        ? 0
        : 1;

  if (props.kicker) {
    drawEditorialKicker(props.kicker, th, introAlpha, 90);
  }
  drawEditorialHeader(props.title || 'TREND', th, introAlpha, props.kicker ? 156 : 145);

  const chartLeft = 240;
  const chartRight = WIDTH - 220;
  const chartTop = 275;
  const chartBottom = 845;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  const vals = points.map((p) => Number(p.value) || 0);
  const minVal = Math.min(0, ...vals);
  const maxRaw = Math.max(...vals, minVal + 1);
  const maxVal = maxRaw + (maxRaw - minVal) * 0.16;
  const range = Math.max(1, maxVal - minVal);

  const coords = points.map((pt, i) => ({
    x: chartLeft + (points.length > 1 ? (chartW * i) / (points.length - 1) : chartW / 2),
    y: chartBottom - ((Number(pt.value || 0) - minVal) / range) * chartH,
    label: String(pt.label || ''),
    value: Number(pt.value) || 0,
  }));

  const hlIdx =
    Number.isInteger(Number(props.highlightIndex)) &&
    Number(props.highlightIndex) >= 0 &&
    Number(props.highlightIndex) < points.length
      ? Number(props.highlightIndex)
      : points.length - 1;

  ctx.save();
  ctx.globalAlpha = introAlpha;

  ctx.strokeStyle = th.dashLine;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec('mono', 22, 700);
  for (let i = 0; i <= 4; i++) {
    const y = chartBottom - (chartH * i) / 4;
    const tickVal = minVal + (range * i) / 4;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();
    ctx.fillStyle = th.muted;
    ctx.fillText(formatMetricNumber(tickVal, { prefix, suffix, decimals: 0 }), chartLeft - 24, y);
  }
  ctx.setLineDash([]);

  ctx.strokeStyle = th.axisLine;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(chartLeft, chartTop - 10);
  ctx.lineTo(chartLeft, chartBottom);
  ctx.lineTo(chartRight, chartBottom);
  ctx.stroke();

  const drawDur = Math.min(2100, Math.max(920, durationMs * 0.54));
  const lineProgress = drawStroke(currentMs / 1000, 0.2, drawDur / 1000);
  const revealX = chartLeft + chartW * lineProgress;

  if (lineProgress > 0.01 && coords.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(chartLeft - 20, chartTop - 60, revealX - chartLeft + 24, chartH + 120);
    ctx.clip();

    const traceSmoothCurve = () => {
      ctx.moveTo(coords[0].x, coords[0].y);
      if (coords.length === 2) {
        ctx.lineTo(coords[1].x, coords[1].y);
        return;
      }
      for (let i = 1; i < coords.length - 1; i++) {
        const midX = (coords[i].x + coords[i + 1].x) / 2;
        const midY = (coords[i].y + coords[i + 1].y) / 2;
        ctx.quadraticCurveTo(coords[i].x, coords[i].y, midX, midY);
      }
      const last = coords[coords.length - 1];
      ctx.lineTo(last.x, last.y);
    };

    const areaGrad = ctx.createLinearGradient(0, chartTop, 0, chartBottom);
    areaGrad.addColorStop(0, th.isLight ? 'rgba(196, 129, 18, 0.22)' : 'rgba(229, 169, 60, 0.24)');
    areaGrad.addColorStop(1, 'rgba(229, 169, 60, 0.0)');
    ctx.beginPath();
    ctx.moveTo(coords[0].x, chartBottom);
    ctx.lineTo(coords[0].x, coords[0].y);
    traceSmoothCurve();
    ctx.lineTo(coords[coords.length - 1].x, chartBottom);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (!th.isLight) {
      ctx.shadowColor = 'rgba(229, 169, 60, 0.36)';
      ctx.shadowBlur = 18;
    }
    ctx.beginPath();
    traceSmoothCurve();
    ctx.stroke();
    clearShadow();
    ctx.restore();
  }

  coords.forEach((c, idx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = idx === hlIdx ? th.text : th.muted;
    ctx.font = fontSpec('mono', 26, idx === hlIdx ? 800 : 700);
    ctx.fillText(c.label, c.x, chartBottom + 48);

    const reachRatio = coords.length > 1 ? idx / (coords.length - 1) : 0;
    const dotT = clamp01((lineProgress - reachRatio * 0.9) / 0.1 + (reachRatio === 0 ? 1 : 0));
    if (dotT <= 0.02) return;
    const dotPop = easeSpring(dotT, 1.5);
    const isHl = idx === hlIdx;
    const r = (isHl ? 14 : 9) * dotPop;

    ctx.beginPath();
    ctx.arc(c.x, c.y, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = isHl ? 'rgba(217, 56, 41, 0.25)' : 'rgba(229, 169, 60, 0.20)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isHl ? th.danger : lineColor;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = th.bgOuter;
    ctx.stroke();

    if (isHl) {
      const hlReachMs = 220 + drawDur * reachRatio + 140;
      const callT = clamp01((currentMs - hlReachMs) / 420);
      if (callT > 0.02) {
        const callPop = easeSpring(callT, 1.3);
        const valText = formatMetricNumber(c.value, { prefix, suffix, decimals });
        const focusNote = String(props.annotation || props.highlightLabel || '').trim();
        const fullTag = focusNote ? `${focusNote.toUpperCase()} · ${valText}` : valText;
        ctx.font = fontSpec('mono', 30, 800);
        const bw = Math.max(150, ctx.measureText(fullTag).width + 48);
        const bh = 58;
        const bx = Math.max(chartLeft + 10, Math.min(chartRight - bw - 10, c.x - bw / 2));
        const by = Math.max(chartTop - 30, c.y - 102);

        ctx.save();
        ctx.translate(bx + bw / 2, by + bh / 2);
        ctx.scale(0.82 + 0.18 * callPop, 0.82 + 0.18 * callPop);
        ctx.translate(-(bx + bw / 2), -(by + bh / 2));
        applyCardShadow(th);
        drawRoundedRect(bx, by, bw, bh, 14);
        ctx.fillStyle = th.danger;
        ctx.fill();
        clearShadow();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fullTag, bx + bw / 2, by + bh / 2 + 1);
        ctx.restore();

        drawEditorialAccent(
          props.accentStyle || 'hand_circle',
          { cx: c.x, cy: c.y, w: 92, h: 92 },
          currentMs,
          hlReachMs,
          { color: th.danger, seed: 67 }
        );
        drawRoughArrow(bx + bw * 0.72, by + bh + 4, c.x - 10, c.y - 26, {
          color: th.danger,
          strokeWidth: 3.2,
          progress: drawStroke(currentMs / 1000, (hlReachMs + 120) / 1000, 0.36),
          seed: _activeSceneSeed + 71,
        });
      }
    }
  });

  ctx.restore();
}

/**
 * Template 14: callout_zoom (Document / Evidence / Quote Magnifier — Vox-Style Focus Strip)
 * Props: { sourceLabel, contextTop, highlightQuote, contextBottom, calloutNote, imagePath, theme, accentStyle }
 */
function drawCalloutZoom(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 280));
  const zoomSpring = easeSpring(clamp01((currentMs - 100) / 560), 1.15);
  const hlProgress = clamp01((currentMs - 560) / 680);
  const noteProgress = clamp01((currentMs - 1020) / 500);

  const imgKey = props.imagePath || props.image;
  const loadedDocImg = imgKey ? loadedImages.get(imgKey) : null;

  ctx.save();
  ctx.globalAlpha = introAlpha;

  const isStory = isStoryToneProps(props);
  const rawSourceCandidate = props.showTopBadges === true
    ? (props.sourceLabel === '' ? '' : props.sourceLabel || (isStory ? '' : 'KEY EXCERPT'))
    : '';
  const localizedSource = rawSourceCandidate ? smartUpper(localizeLabel(rawSourceCandidate, props)) : '';
  const sourceLbl = isStory && isCorporateBadgeForStory(localizedSource) ? '' : localizedSource;

  // V4.3.1: Measure wrapped quote lines FIRST so cream paper card height adapts dynamically to 1-3 lines!
  const stripW = 1560;
  const quote = formatNumbersInText(cleanDisplayText(props.highlightQuote || 'Every single mistake stays public.'), _activeLang);
  const maxTextW = stripW - 144;
  let qFontSize = quote.length > 82 ? 64 : quote.length > 56 ? 72 : 82;
  ctx.font = fontSpec('display', qFontSize, 700);
  let lines = wrapTextLines(quote, maxTextW);
  while (lines.length > 3 && qFontSize > 54) {
    qFontSize -= 4;
    ctx.font = fontSpec('display', qFontSize, 700);
    lines = wrapTextLines(quote, maxTextW);
  }
  lines = lines.slice(0, 3);
  const qLineH = Math.round(qFontSize * 1.26);
  const blockH = lines.length * qLineH;

  const topPad = (sourceLbl ? 94 : 64) + (props.contextTop ? 54 : 0);
  const botPad = props.contextBottom ? 88 : 64;
  const stripH = Math.max(236, Math.min(520, Math.round(topPad + blockH + botPad)));
  const stripX = (WIDTH - stripW) / 2;
  const stripY = Math.round((HEIGHT - stripH) / 2);

  const docW = 1480;
  const docH = Math.max(stripH + 170, Math.min(820, stripH + 240));
  const docX = (WIDTH - docW) / 2;
  const docY = Math.round((HEIGHT - docH) / 2);

  ctx.save();
  drawRoundedRect(docX, docY, docW, docH, 18);
  ctx.clip();

  if (loadedDocImg) {
    ctx.filter = 'blur(7px) brightness(0.62)';
    const sc = Math.max(docW / loadedDocImg.naturalWidth, docH / loadedDocImg.naturalHeight);
    const dw = loadedDocImg.naturalWidth * sc;
    const dh = loadedDocImg.naturalHeight * sc;
    ctx.drawImage(loadedDocImg, docX + (docW - dw) / 2, docY + (docH - dh) / 2, dw, dh);
    ctx.filter = 'none';
  } else {
    ctx.fillStyle = th.isLight ? '#E7E1D3' : '#1A202A';
    ctx.fillRect(docX, docY, docW, docH);

    ctx.fillStyle = th.isLight ? 'rgba(20,21,24,0.10)' : 'rgba(242,239,233,0.07)';
    const fakeWidths = [0.74, 0.92, 0.86, 0.62, 0.95, 0.82, 0.78, 0.89, 0.68, 0.91, 0.84, 0.56];
    for (let i = 0; i < fakeWidths.length; i++) {
      const fy = docY + 46 + i * 56;
      if (fy > docY + docH - 36) break;
      if (fy > stripY - 12 && fy < stripY + stripH + 12) continue;
      drawRoundedRect(docX + 90, fy, (docW - 180) * fakeWidths[i], 18, 6);
      ctx.fill();
    }
  }

  ctx.fillStyle = th.isLight ? 'rgba(20, 21, 24, 0.24)' : 'rgba(10, 12, 16, 0.56)';
  ctx.fillRect(docX, docY, docW, docH);
  ctx.restore();

  const popScale = 0.94 + 0.06 * zoomSpring;

  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.scale(popScale, popScale);
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);

  // Soft layered depth shadow + warm cream paper card with subtle warm gray border
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(stripX, stripY, stripW, stripH, 18);
  const paperStripGrad = ctx.createLinearGradient(stripX, stripY, stripX, stripY + stripH);
  paperStripGrad.addColorStop(0, '#F7F4EC');
  paperStripGrad.addColorStop(1, '#EFEAE0');
  ctx.fillStyle = paperStripGrad;
  ctx.fill();
  ctx.restore();

  // Subtle warm gray perimeter border
  drawRoundedRect(stripX + 0.5, stripY + 0.5, stripW - 1, stripH - 1, 18);
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawRoundedRect(stripX, stripY, 10, stripH, [18, 0, 0, 18]);
  ctx.fillStyle = COLORS.danger;
  ctx.fill();

  if (sourceLbl) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.danger;
    ctx.font = fontSpec('mono', 24, 600);
    ctx.fillText(sourceLbl, stripX + 72, stripY + 52);
  }

  if (props.contextTop) {
    ctx.fillStyle = 'rgba(20, 21, 24, 0.38)';
    ctx.font = fontSpec('body', 26, 600);
    drawEditorialLine(ctx, clipTextAtWord(props.contextTop, 84), stripX + 72, stripY + (sourceLbl ? 96 : 54), 'left');
  }

  const startTextY = stripY + topPad + Math.max(0, (stripH - topPad - botPad - blockH) / 2);

  // V3.6.2: Highlight ONLY a focused 2-4 word phrase (<= 45% of quote), NEVER paint the entire quote yellow!
  let calloutFocus = formatNumbersInText(cleanDisplayText(props.highlightWord || ''), _activeLang);
  const maxFocusChars = Math.max(8, Math.floor(quote.length * 0.45));
  if (!calloutFocus || calloutFocus.length > maxFocusChars || calloutFocus.split(/\s+/).length > 4) {
    const qWords = quote.split(/\s+/).filter(Boolean);
    if (qWords.length >= 4) {
      const pickEnd = Math.max(2, qWords.length - 1);
      let cand = qWords.slice(Math.max(0, pickEnd - 3), pickEnd).join(' ').replace(/[.,!?;:…"'”’)\]]+$/g, '').trim();
      while (cand.length > maxFocusChars && cand.split(/\s+/).length > 1) {
        cand = cand.split(/\s+/).slice(1).join(' ');
      }
      calloutFocus = cand;
    } else {
      calloutFocus = '';
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const calloutSpans = calloutFocus ? findContiguousHighlightSpans(ctx, lines, calloutFocus) : [];
  const totalHlChars = calloutSpans.reduce((s, sp) => s + (sp.sliceText || '').length, 0);
  if (typeof window !== 'undefined' && window.__v33Helpers) {
    window.__v33Helpers.lastCalloutHighlight = {
      focus: calloutFocus,
      highlightedChars: totalHlChars,
      quoteChars: quote.length,
      ratio: quote.length > 0 ? totalHlChars / quote.length : 0,
      spans: calloutSpans,
    };
  }
  calloutSpans.forEach((sp, si) => {
    const ly = startTextY + sp.lineIdx * qLineH;
    const spanHlP = clamp01(hlProgress * Math.max(1, calloutSpans.length) - si);
    drawHighlighterStroke(
      stripX + 62 + sp.xOffset,
      ly + qFontSize * 0.1,
      sp.width + 14,
      qFontSize * 0.94,
      spanHlP,
      'rgba(245, 158, 11, 0.26)',
      { isLight: true, mode: 'paper_brush', variant: props.mood === 'warning' ? 'danger' : 'amber' }
    );
  });

  ctx.fillStyle = '#141518';
  lines.forEach((line, li) => {
    drawEditorialLine(ctx, line, stripX + 68, startTextY + li * qLineH, 'left');
  });

  if (props.contextBottom) {
    ctx.fillStyle = 'rgba(20, 21, 24, 0.36)';
    ctx.font = fontSpec('body', 25, 600);
    drawEditorialLine(ctx, clipTextAtWord(props.contextBottom, 88), stripX + 68, stripY + stripH - 58, 'left');
  }

  ctx.restore();

  const rawNoteCandidate = props.showTopBadges === true && props.calloutNote ? smartUpper(cleanDisplayText(props.calloutNote)) : '';
  const dedupedNote = isStory && isCorporateBadgeForStory(rawNoteCandidate) ? '' : rawNoteCandidate;
  if (dedupedNote && dedupedNote !== sourceLbl && noteProgress > 0.02) {
    const noteText = dedupedNote;
    const notePop = easeSpring(noteProgress, 1.35);
    const nx = WIDTH / 2;
    const ny = stripY + stripH + 74;

    ctx.save();
    ctx.translate(nx, ny);
    ctx.scale(0.86 + 0.14 * notePop, 0.86 + 0.14 * notePop);
    ctx.font = fontSpec('mono', 24, 600);
    const nw = Math.max(180, ctx.measureText(noteText).width + 48);
    drawRoundedRect(-nw / 2, -26, nw, 52, 999);
    ctx.fillStyle = COLORS.danger;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(noteText, 0, 1);
    ctx.restore();
  }

  if (!dedupedNote) {
    drawCardFooter(ctx, rc, {
      props,
      th,
      currentMs,
      durationMs,
      contentBottomY: stripY + stripH + 18,
      zoneLeft: stripX + 120,
      zoneRight: stripX + stripW - 120,
      zoneBottom: HEIGHT - 54,
      insideCard: false,
    });
  }

  ctx.restore();
}

/**
 * Template 15: process_flow (System / Workflow Diagram — A -> B -> C -> D with Rough.js Arrows)
 * Props: { title, steps: [{ label, sublabel, highlight }], theme, accentStyle }
 */
function drawProcessFlow(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 300));
  const defaultSteps = [
    { label: 'IDEA', sublabel: 'Daily Test', highlight: false },
    { label: 'AI BUILD', sublabel: 'Web App', highlight: false },
    { label: 'LAUNCH', sublabel: 'Public', highlight: false },
    { label: 'FUND', sublabel: '$10,000 Goal', highlight: true },
  ];
  const steps = (Array.isArray(props.steps) && props.steps.length >= 2 ? props.steps : defaultSteps).slice(0, 4);

  drawEditorialHeader(props.title || 'HOW IT WORKS', th, introAlpha, 165);

  const count = steps.length;
  const arrowGap = count === 4 ? 86 : 112;
  const sideMargin = 140;
  const boxW = Math.min(410, (WIDTH - sideMargin * 2 - arrowGap * (count - 1)) / count);
  const boxH = 340;
  const totalW = count * boxW + (count - 1) * arrowGap;
  const startX = (WIDTH - totalW) / 2;
  const boxY = 385;
  const beatMs = Math.min(540, Math.max(260, (durationMs * 0.56) / count));

  steps.forEach((step, idx) => {
    const delayMs = 180 + idx * beatMs;
    const localT = clamp01((currentMs - delayMs) / 460);
    const alpha = easeOutCubic(clamp01((currentMs - delayMs) / 220));
    if (alpha <= 0.01) return;

    const spring = easeSpring(localT, 1.25);
    const x = startX + idx * (boxW + arrowGap);
    const dy = (1 - spring) * 44;
    const isHl = Boolean(step.highlight);
    const cx = x + boxW / 2;
    const cy = boxY + dy + boxH / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(0.88 + 0.12 * spring, 0.88 + 0.12 * spring);
    ctx.translate(-cx, -cy);

    ctx.save();
    applyCardShadow(th);
    drawRoundedRect(x, boxY + dy, boxW, boxH, 22);
    ctx.fillStyle = th.cardFill;
    ctx.fill();
    clearShadow();
    ctx.lineWidth = isHl ? 3.5 : 2;
    ctx.strokeStyle = isHl ? th.accent : th.cardBorder;
    ctx.stroke();
    ctx.restore();

    drawRoundedRect(x + 28, boxY + dy + 28, 56, 34, 8);
    ctx.fillStyle = isHl ? th.accent : th.badgeFill;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHl ? '#121316' : th.accent;
    ctx.font = fontSpec('mono', 18, 800);
    ctx.fillText(`0${idx + 1}`, x + 56, boxY + dy + 46);

    const lbl = String(step.label || '').trim().toLocaleUpperCase('tr-TR');
    const lblSize = fitFontSize(lbl, boxW - 52, count === 4 ? 40 : 48, 22, 800, 'body');
    ctx.fillStyle = isHl ? th.accent : th.text;
    ctx.font = fontSpec('body', lblSize, 800);
    ctx.fillText(lbl, cx, boxY + dy + (step.sublabel ? 168 : 190));

    if (step.sublabel) {
      const sub = String(step.sublabel).trim();
      const subSize = fitFontSize(sub, boxW - 48, 25, 17, 600, 'body');
      ctx.fillStyle = th.muted;
      ctx.font = fontSpec('body', subSize, 600);
      ctx.fillText(sub, cx, boxY + dy + 236);
    }

    if (isHl && props.roughEmphasis !== false) {
      drawEditorialAccent(
        props.accentStyle || 'bracket',
        { cx, cy: boxY + dy + 196, w: Math.max(150, boxW - 104), h: 136 },
        currentMs,
        delayMs + 420,
        { color: th.danger, seed: 140 + idx * 7 }
      );
    }

    ctx.restore();

    if (idx < count - 1) {
      const arrowDelay = delayMs + beatMs * 0.48;
      const arrowP = clamp01((currentMs - arrowDelay) / 380);
      if (arrowP > 0.02) {
        const ax1 = x + boxW + 10;
        const ax2 = x + boxW + arrowGap - 10;
        const ay = boxY + boxH / 2;
        drawRoughArrow(ax1, ay, ax2, ay, {
          color: steps[idx + 1]?.highlight ? th.accent : th.muted,
          strokeWidth: 4.5,
          progress: arrowP,
          seed: 70 + idx * 9,
          curveLift: -10,
        });
      }
    }
  });
}

/**
 * Template 16: spectrum_gauge (Editorial Risk / Score / Probability Meter with Spring Needle)
 * Props: { title, leftLabel, rightLabel, value (0-100), valueDisplay, zone: "low"|"mid"|"high", theme, accentStyle }
 */
function drawSpectrumGauge(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 320));
  const cardSpring = easeSpring(clamp01(currentMs / 520), 1.15);

  const targetVal = Math.max(0, Math.min(100, Number(props.value) || 0));
  const zoneRaw = String(props.zone || (targetVal >= 67 ? 'high' : targetVal >= 34 ? 'mid' : 'low')).toLowerCase();
  const zoneColor =
    zoneRaw === 'high' ? th.danger : zoneRaw === 'low' ? (th.isLight ? '#1F8A55' : '#34D399') : th.accent;
  const valueDisplay = String(props.valueDisplay || `${Math.round(targetVal)} / 100`).trim().toLocaleUpperCase('tr-TR');

  drawEditorialHeader(props.title || 'RISK LEVEL', th, introAlpha, 158);

  const panelW = 1480;
  const panelH = 560;
  const panelX = (WIDTH - panelW) / 2;
  const panelY = 265 + (1 - cardSpring) * 40;

  ctx.save();
  ctx.globalAlpha = introAlpha;

  ctx.save();
  applyCardShadow(th);
  drawRoundedRect(panelX, panelY, panelW, panelH, 28);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  ctx.lineWidth = 2;
  ctx.strokeStyle = th.cardBorder;
  ctx.stroke();
  ctx.restore();

  const barX = panelX + 110;
  const barW = panelW - 220;
  const barY = panelY + 340;
  const barH = 44;

  const specGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  specGrad.addColorStop(0, '#2F9E66');
  specGrad.addColorStop(0.5, '#E5A93C');
  specGrad.addColorStop(1, '#D93829');
  drawRoundedRect(barX, barY, barW, barH, 22);
  ctx.fillStyle = specGrad;
  ctx.fill();

  for (let t = 0; t <= 4; t++) {
    const tx = barX + (barW * t) / 4;
    ctx.strokeStyle = th.bgOuter;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, barY + 6);
    ctx.lineTo(tx, barY + barH - 6);
    ctx.stroke();
  }

  ctx.textBaseline = 'middle';
  ctx.font = fontSpec('mono', 28, 800);
  ctx.fillStyle = th.muted;
  ctx.textAlign = 'left';
  ctx.fillText(String(props.leftLabel || 'LOW').toLocaleUpperCase('tr-TR'), barX, barY + 86);
  ctx.textAlign = 'right';
  ctx.fillText(String(props.rightLabel || 'HIGH').toLocaleUpperCase('tr-TR'), barX + barW, barY + 86);

  const needleAnim = easeSpring(clamp01((currentMs - 260) / Math.min(1300, durationMs * 0.48)), 1.25);
  const needleRatio = clamp01((targetVal / 100) * needleAnim);
  const needleX = barX + barW * needleRatio;

  ctx.save();
  ctx.strokeStyle = th.text;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(needleX, barY - 26);
  ctx.lineTo(needleX, barY + barH + 16);
  ctx.stroke();

  ctx.fillStyle = zoneColor;
  ctx.beginPath();
  ctx.moveTo(needleX, barY - 6);
  ctx.lineTo(needleX - 18, barY - 34);
  ctx.lineTo(needleX + 18, barY - 34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const readoutPop = easeSpring(clamp01((currentMs - 480) / 480), 1.3);
  const readoutY = panelY + 148;
  const rFontSize = fitFontSize(valueDisplay, panelW - 220, 108, 48, 800, 'mono');
  ctx.save();
  ctx.translate(WIDTH / 2, readoutY);
  ctx.scale(0.84 + 0.16 * readoutPop, 0.84 + 0.16 * readoutPop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = zoneColor;
  ctx.font = fontSpec('mono', rFontSize, 800);
  if (!th.isLight) {
    ctx.shadowColor = zoneRaw === 'high' ? 'rgba(217,56,41,0.34)' : 'rgba(229,169,60,0.30)';
    ctx.shadowBlur = 24;
  }
  const rW = ctx.measureText(valueDisplay).width;
  ctx.fillText(valueDisplay, 0, 0);
  clearShadow();
  ctx.restore();

  if (props.roughEmphasis !== false) {
    drawEditorialAccent(
      props.accentStyle || 'underline',
      { cx: WIDTH / 2, cy: readoutY, w: Math.min(panelW - 200, rW + 64), h: rFontSize + 24 },
      currentMs,
      780,
      { color: zoneColor, seed: 199 }
    );
  }

  ctx.restore();
}

// ============================================================================
// PHASE 2 EDITORIAL TEMPLATES: kinetic_beat, code_window, browser_card, social_toast
// ============================================================================

function drawKineticBeat(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introAlpha = easeOutCubic(clamp01(currentMs / 280));
  const mood = ['accent', 'warning', 'neutral'].includes(String(props.mood || '').toLowerCase())
    ? String(props.mood).toLowerCase()
    : 'neutral';
  const moodColor = mood === 'warning' ? th.danger : th.accent;

  const rawLines = Array.isArray(props.lines) && props.lines.length > 0
    ? props.lines.map((s) => formatNumbersInText(cleanDisplayText(s), _activeLang)).filter(Boolean)
    : [];
  const fullText = formatNumbersInText(
    cleanDisplayText(rawLines.length > 0 ? rawLines.join(' ') : String(props.text || 'Every detail matters.')),
    _activeLang
  );
  const highlightWord = formatNumbersInText(cleanDisplayText(props.highlightWord || ''), _activeLang);

  const safeMaxW = 1620;
  const wordCnt = fullText.split(/\s+/).filter(Boolean).length;
  let fontSize = wordCnt <= 5 && fullText.length <= 34 ? 110 : fullText.length > 96 ? 70 : fullText.length > 68 ? 80 : fullText.length > 44 ? 92 : 104;
  ctx.font = fontSpec('display', fontSize, 700);
  let displayLines = rawLines.length >= 2 && rawLines.every((l) => ctx.measureText(l).width <= safeMaxW)
    ? rawLines.slice(0, 4)
    : wrapTextLines(fullText, safeMaxW);
  while (displayLines.length > 4 && fontSize > 62) {
    fontSize -= 6;
    ctx.font = fontSpec('display', fontSize, 700);
    displayLines = wrapTextLines(fullText, safeMaxW);
  }
  displayLines = displayLines.slice(0, 4);

  const lineHeight = Math.round(fontSize * 1.24);
  const blockH = displayLines.length * lineHeight;
  const startY = HEIGHT / 2 - blockH / 2 + lineHeight * 0.5 + (props.kicker ? 14 : -18);

  ctx.save();
  if (props.transparent || props.backgroundMode === 'capcut_overlay') {
    ctx.save();
    ctx.globalAlpha = introAlpha * 0.88;
    const plateH = blockH + (props.kicker ? 220 : 150);
    drawRoundedRect(170, HEIGHT / 2 - plateH / 2, WIDTH - 340, plateH, 28);
    ctx.fillStyle = 'rgba(18, 19, 22, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 239, 233, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  const rawKineticKicker = props.kicker ? localizeLabel(props.kicker, props) : '';
  const kineticKicker = isStoryToneProps(props) && isCorporateBadgeForStory(rawKineticKicker) ? '' : rawKineticKicker;
  if (kineticKicker) {
    drawEditorialKicker(kineticKicker, th, introAlpha, Math.max(130, startY - lineHeight * 0.88 - 54), props.icon || '');
  }

  const hlLower = highlightWord.toLowerCase();
  const baseDisplayFont = fontSpec('display', fontSize, 700);
  const italicDisplayFont = fontSpec('display', fontSize, 700, 'italic');
  ctx.font = baseDisplayFont;
  const kineticContigSpans = hlLower ? findContiguousHighlightSpans(ctx, displayLines, highlightWord) : [];
  const kineticSpanByLine = new Map(kineticContigSpans.map((sp) => [sp.lineIdx, sp]));
  let hlBox = null;
  let hlDelay = 480;

  // V5.0.1 Living Canvas: Whisper live spoken-word spotlighting so kinetic_beat stays alive across the full duration!
  const tSecNow = currentMs / 1000;
  const durSecNow = Math.max(0.4, durationMs / 1000);
  const sceneWordsArr = Array.isArray(props._sceneWords) && props._sceneWords.length > 0
    ? props._sceneWords
    : Array.isArray(props.words) && props.words.length > 0
      ? props.words
      : [];
  let activeSpokenWord = '';
  if (sceneWordsArr.length > 0) {
    for (let wi = 0; wi < sceneWordsArr.length; wi++) {
      const wt = Number(sceneWordsArr[wi]?.t);
      if (Number.isFinite(wt) && tSecNow >= wt - 0.06) {
        activeSpokenWord = String(sceneWordsArr[wi]?.w || '').trim();
      }
    }
  } else {
    // Proportional reading cursor fallback when Whisper words[] are absent
    const allTokens = fullText.split(/\s+/).filter(Boolean);
    if (allTokens.length > 1) {
      const activeIdx = Math.min(allTokens.length - 1, Math.floor(clamp01(tSecNow / (durSecNow * 0.88)) * allTokens.length));
      activeSpokenWord = allTokens[activeIdx] || '';
    }
  }
  const activeSpokenNorm = activeSpokenWord.replace(/^[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]+|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]+$/g, '').toLocaleLowerCase('tr-TR');

  displayLines.forEach((line, idx) => {
    const delayMs = 90 + idx * Math.min(260, Math.round((durationMs * 0.24) / Math.max(1, displayLines.length)));
    const t = clamp01((currentMs - delayMs) / 340);
    const alpha = easeOutCubic(t);
    const slideY = lerp(24, 0, easeOutCubic(t));
    if (alpha <= 0.01) return;

    const ly = startY + idx * lineHeight + slideY;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = baseDisplayFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lineTarget = kineticSpanByLine.get(idx)?.sliceText || '';
    const run = measureItalicHighlightRun(
      ctx,
      line,
      lineTarget,
      baseDisplayFont,
      italicDisplayFont
    );
    const lineLeft = WIDTH / 2 - run.totalWidth / 2;

    const styleChoice = props.accentStyle || (mood === 'neutral' ? 'underline' : 'highlighter');
    let useGlassTextColor = null;
    if (run.matched) {
      const boxForLine = {
        x: lineLeft + run.beforeW,
        y: ly - fontSize * 0.50,
        w: run.targetW,
        h: fontSize * 1.02,
        cx: lineLeft + run.beforeW + run.targetW / 2,
        cy: ly,
      };
      if (!hlBox) {
        hlBox = boxForLine;
        hlDelay = delayMs + 220;
      }

      if (styleChoice === 'highlighter') {
        const wipeP = drawStroke(currentMs / 1000, (delayMs + 220) / 1000, 0.42);
        const wipeColor =
          mood === 'warning'
            ? th.isLight
              ? 'rgba(239, 68, 68, 0.18)'
              : 'rgba(255, 107, 107, 0.20)'
            : th.isLight
              ? 'rgba(245, 158, 11, 0.26)'
              : 'rgba(255, 190, 66, 0.20)';
        drawHighlighterStroke(boxForLine.x - 10, boxForLine.y + 4, boxForLine.w + 20, boxForLine.h - 4, wipeP, wipeColor, {
          isLight: th.isLight,
          variant: mood === 'warning' ? 'danger' : 'amber',
          radius: 8,
        });
        if (!th.isLight) {
          useGlassTextColor = mood === 'warning' ? '#FFE4E6' : '#FFD166';
        }
      }
    } else if (activeSpokenNorm.length >= 3) {
      // Subtle live Whisper spoken-word glow pill moving with narration
      const lineWords = line.split(/\s+/).filter(Boolean);
      let cursorX = lineLeft;
      for (const lw of lineWords) {
        const lwW = ctx.measureText(lw).width;
        const spW = ctx.measureText(' ').width;
        const lwNorm = lw.replace(/^[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]+|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]+$/g, '').toLocaleLowerCase('tr-TR');
        if (lwNorm && lwNorm === activeSpokenNorm) {
          ctx.save();
          ctx.fillStyle = th.isLight ? 'rgba(217, 119, 6, 0.14)' : 'rgba(255, 209, 102, 0.14)';
          ctx.beginPath();
          ctx.roundRect(cursorX - 8, ly - fontSize * 0.46, lwW + 16, fontSize * 0.92, 10);
          ctx.fill();
          ctx.restore();
          break;
        }
        cursorX += lwW + spW;
      }
    }

    ctx.fillStyle = th.text;
    drawItalicHighlightRun(ctx, run, WIDTH / 2, ly, 'center', baseDisplayFont, italicDisplayFont, useGlassTextColor);
    ctx.restore();
  });

  // V4.3.1 Zero Overlap Rule: NEVER draw a red underline when the background highlighter glass box is active!
  if (hlBox) {
    const styleChoice = props.accentStyle || (mood === 'neutral' ? 'underline' : 'highlighter');
    if (styleChoice !== 'highlighter') {
      drawEditorialAccent(
        styleChoice,
        { cx: hlBox.cx, cy: hlBox.cy, w: hlBox.w + 28, h: hlBox.h + 14 },
        currentMs,
        hlDelay,
        { color: moodColor, seed: 83, isLight: th.isLight }
      );
    }
  }

  const ruleY = Math.min(820, startY + blockH - lineHeight * 0.1 + 32);
  const ruleP = easeOutCubic(clamp01((currentMs - 260) / 480));
  const ruleW = 160 * ruleP;
  drawRoundedRect(WIDTH / 2 - ruleW / 2, ruleY, ruleW, 5, 3);
  ctx.fillStyle = moodColor;
  ctx.fill();

  drawCardFooter(ctx, rc, {
    props,
    th,
    currentMs,
    durationMs,
    contentBottomY: ruleY + 22,
    zoneLeft: 260,
    zoneRight: WIDTH - 260,
    zoneBottom: HEIGHT - 58,
    insideCard: false,
  });

  ctx.restore();
}

function tokenizeCodeLine(line, language = 'js') {
  const str = String(line || '');
  if (!str) return [{ text: '', color: '#F2EFE9' }];
  const trimmed = str.trimStart();
  if (
    (language === 'js' && (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*'))) ||
    (language === 'bash' && trimmed.startsWith('#'))
  ) {
    return [{ text: str, color: '#7D8590' }];
  }

  const kwSet = new Set([
    'const', 'let', 'var', 'function', 'async', 'await', 'return', 'if', 'else', 'for', 'while',
    'import', 'export', 'from', 'new', 'try', 'catch', 'throw', 'true', 'false', 'null', 'npm',
    'node', 'git', 'ffmpeg', 'curl', 'npx', 'run', 'commit', 'push',
  ]);
  const tokens = [];
  const rx = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/.*$|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_$][\w$-]*\b|[^\s"'`\w]+|\s+)/g;
  let m;
  while ((m = rx.exec(str)) !== null) {
    const tok = m[0];
    let color = '#E6EDF3';
    if (tok.startsWith('//')) color = '#7D8590';
    else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) color = '#86EFAC';
    else if (/^\d/.test(tok)) color = '#FCA5A5';
    else if (kwSet.has(tok)) color = '#E5A93C';
    else if (/^[{}()[\].,:;=<>&|+-/*?!]+$/.test(tok)) color = '#9A9DA6';
    tokens.push({ text: tok, color });
  }
  return tokens;
}

function drawCodeWindow(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introT = clamp01(currentMs / 360);
  const introAlpha = easeOutCubic(introT);
  const popScale = 0.94 + 0.06 * easeOutBack(introT, 1.25);

  const filename = String(props.filename || 'index.js').trim();
  const extMatch = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  const extMap = {
    py: 'py',
    css: 'css',
    scss: 'css',
    js: 'js',
    mjs: 'js',
    cjs: 'js',
    jsx: 'js',
    ts: 'ts',
    tsx: 'ts',
    json: 'json',
    sh: 'bash',
    bash: 'bash',
    ps1: 'bash',
    html: 'html',
    sql: 'sql',
    txt: 'text',
    log: 'text',
  };
  const inferredFromExt = extMatch && extMap[extMatch[1]] ? extMap[extMatch[1]] : null;
  const rawLang = String(props.language || '').trim().toLowerCase();
  const language = inferredFromExt || (['js', 'ts', 'py', 'css', 'bash', 'json', 'html', 'sql', 'text'].includes(rawLang) ? rawLang : 'js');
  const sanitizeCodeStr = (s) =>
    String(s ?? '').replace(/\b(background(?:-color)?|color|border(?:-color)?|fill|stroke)\s*:\s*#\s*(;|$)/gi, '$1: #121316$2');
  const rawLines = Array.isArray(props.codeLines) && props.codeLines.length > 0
    ? props.codeLines.map((l) => sanitizeCodeStr(l))
    : ['// Editorial code preview', 'const status = "ready";'];
  const codeLines = rawLines.slice(0, 8);
  const hlLine = Number.isInteger(Number(props.highlightLine)) && Number(props.highlightLine) >= 1
    ? Math.min(codeLines.length, Number(props.highlightLine))
    : 0;
  const callout = String(props.callout || '').trim();

  if (props.kicker) {
    drawEditorialKicker(props.kicker, th, introAlpha, 98, language === 'bash' ? 'terminal' : 'code');
  }

  const winW = 1460;
  const headerH = 68;
  const lineH = codeLines.length >= 7 ? 62 : 70;
  const bodyPadY = 44;
  const winH = Math.min(720, headerH + bodyPadY * 2 + codeLines.length * lineH);
  const winX = (WIDTH - winW) / 2;
  const winY = (HEIGHT - winH) / 2 + (props.kicker ? 26 : 0) - (callout ? 20 : 0);

  ctx.save();
  ctx.globalAlpha = introAlpha;
  ctx.translate(WIDTH / 2, winY + winH / 2);
  ctx.scale(popScale, popScale);
  ctx.translate(-WIDTH / 2, -(winY + winH / 2));

  applyCardShadow(th);
  drawRoundedRect(winX, winY, winW, winH, 22);
  ctx.fillStyle = '#0F1117';
  ctx.fill();
  clearShadow();
  ctx.strokeStyle = th.isLight ? 'rgba(20, 21, 24, 0.24)' : 'rgba(242, 239, 233, 0.16)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(winX, winY, winW, headerH, [22, 22, 0, 0]);
  ctx.fillStyle = '#171A22';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 239, 233, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(winX, winY + headerH);
  ctx.lineTo(winX + winW, winY + headerH);
  ctx.stroke();

  ['#C85A5A', '#C99A45', '#5C7285'].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(winX + 34 + i * 24, winY + headerH / 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  drawIcon(ctx, language === 'bash' ? 'terminal' : 'code', winX + 124, winY + headerH / 2 - 12, 24, COLORS.amber, 2.2);
  ctx.fillStyle = '#F2EFE9';
  ctx.font = fontSpec('mono', 24, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(filename.slice(0, 48), winX + 160, winY + headerH / 2 + 1);

  const langLabel = language.toUpperCase();
  ctx.font = fontSpec('mono', 18, 800);
  const lbW = Math.max(78, ctx.measureText(langLabel).width + 28);
  drawRoundedRect(winX + winW - lbW - 26, winY + headerH / 2 - 17, lbW, 34, 8);
  ctx.fillStyle = 'rgba(229, 169, 60, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(229, 169, 60, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.amber;
  ctx.textAlign = 'center';
  ctx.fillText(langLabel, winX + winW - lbW / 2 - 26, winY + headerH / 2 + 1);

  const gutterX = winX + 82;
  const codeX = winX + 114;
  const maxCodeW = winW - 150;
  const beatMs = Math.min(260, Math.max(110, (durationMs * 0.44) / Math.max(1, codeLines.length)));
  let hlRowY = null;

  codeLines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const delayMs = 200 + idx * beatMs;
    const lineT = clamp01((currentMs - delayMs) / 280);
    if (lineT <= 0.01) return;

    const rowTop = winY + headerH + bodyPadY + idx * lineH;
    const rowCy = rowTop + lineH * 0.48;
    const isHl = hlLine === lineNum;
    if (isHl) hlRowY = rowCy;

    ctx.save();
    ctx.globalAlpha = easeOutCubic(lineT);

    if (isHl) {
      ctx.fillStyle = 'rgba(229, 169, 60, 0.13)';
      ctx.fillRect(winX + 4, rowTop - 4, winW - 8, lineH - 2);
      ctx.fillStyle = COLORS.amber;
      ctx.fillRect(winX + 4, rowTop - 4, 6, lineH - 2);
    }

    ctx.font = fontSpec('mono', 26, 600);
    ctx.fillStyle = isHl ? COLORS.amber : '#525866';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(lineNum), gutterX, rowCy);

    ctx.save();
    ctx.beginPath();
    ctx.rect(codeX - 4, rowTop - 6, maxCodeW, lineH + 10);
    ctx.clip();

    const charReveal = Math.max(1, Math.ceil(line.length * easeOutCubic(clamp01((currentMs - delayMs) / 340))));
    const visibleSlice = line.slice(0, charReveal);
    const tokens = tokenizeCodeLine(visibleSlice, language);

    ctx.font = fontSpec('mono', 30, 600);
    ctx.textAlign = 'left';
    let cx = codeX;
    for (const tok of tokens) {
      ctx.fillStyle = tok.color;
      ctx.fillText(tok.text, cx, rowCy);
      cx += ctx.measureText(tok.text).width;
    }

    if (charReveal < line.length) {
      ctx.fillStyle = COLORS.amber;
      ctx.fillRect(cx + 3, rowCy - 16, 12, 32);
    }
    ctx.restore();
    ctx.restore();
  });

  if (callout) {
    const callDelay = 360 + codeLines.length * beatMs * 0.72;
    const callT = clamp01((currentMs - callDelay) / 360);
    if (callT > 0.02) {
      const pop = easeOutBack(callT, 1.3);
      ctx.save();
      ctx.globalAlpha = easeOutCubic(callT);
      const callFont = fitFontSize(callout, 640, 28, 20, 800, 'body');
      ctx.font = fontSpec('body', callFont, 800);
      const pillW = Math.min(720, Math.max(220, ctx.measureText(callout).width + 58));
      const pillH = 62;
      const px = winX + winW - pillW - 18;
      const py = Math.min(HEIGHT - 102, winY + winH + 28);

      ctx.translate(px + pillW / 2, py + pillH / 2);
      ctx.scale(0.86 + 0.14 * pop, 0.86 + 0.14 * pop);
      ctx.translate(-(px + pillW / 2), -(py + pillH / 2));

      applyCardShadow(th);
      drawRoundedRect(px, py, pillW, pillH, 14);
      ctx.fillStyle = th.danger;
      ctx.fill();
      clearShadow();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout, px + pillW / 2, py + pillH / 2 + 1);
      ctx.restore();

      if (hlRowY) {
        drawRoughArrow(px + 28, py - 4, winX + winW - 90, hlRowY + 12, {
          color: th.danger,
          strokeWidth: 3.5,
          progress: clamp01((currentMs - callDelay - 120) / 360),
          seed: 73,
        });
      }
    }
  }

  ctx.restore();
}

function drawBrowserCard(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const introT = clamp01(currentMs / 380);
  const introAlpha = easeOutCubic(introT);
  const popScale = 0.94 + 0.06 * easeOutBack(introT, 1.2);

  const url = String(props.url || 'localhost:3001').trim();
  const badge = String(props.badge || '').trim();
  const title = String(props.title || 'Web Update').trim();
  const body = String(props.body || '').trim();
  const rawMetricPill = String(props.metricPill || '').trim();
  // V4.0.2 Defense-in-depth guard: never draw fabricated "1.200.000 Görüntülenme" placeholder pills
  const isFakeViewsBoilerplate =
    /(?:^|\b)(?:1[.,]200[.,]000|1[.,]2\s*[mM])\s*(?:görüntülenme|izlenme|views?)\b/iu.test(rawMetricPill);
  const metricPill = isFakeViewsBoilerplate ? '' : rawMetricPill;
  const calloutStyle = ['circle', 'underline', 'none'].includes(String(props.calloutStyle || '').toLowerCase())
    ? String(props.calloutStyle).toLowerCase()
    : 'circle';
  const iconName = sanitizeIconName(props.icon || 'globe', 'globe');

  const cardW = 1360;
  const chromeH = 74;
  const cardH = 620;
  const cardX = (WIDTH - cardW) / 2;
  const cardY = (HEIGHT - cardH) / 2;

  ctx.save();
  ctx.globalAlpha = introAlpha;
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.scale(popScale, popScale);
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);

  applyCardShadow(th);
  drawRoundedRect(cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(cardX, cardY, cardW, chromeH, [24, 24, 0, 0]);
  ctx.fillStyle = th.isLight ? 'rgba(20, 21, 24, 0.05)' : 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + chromeH);
  ctx.lineTo(cardX + cardW, cardY + chromeH);
  ctx.stroke();

  ['#C85A5A', '#C99A45', '#5C7285'].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(cardX + 36 + i * 24, cardY + chromeH / 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  const urlW = 680;
  const urlH = 42;
  const urlX = WIDTH / 2 - urlW / 2;
  const urlY = cardY + (chromeH - urlH) / 2;
  drawRoundedRect(urlX, urlY, urlW, urlH, 999);
  ctx.fillStyle = th.isLight ? 'rgba(20, 21, 24, 0.06)' : 'rgba(18, 19, 22, 0.82)';
  ctx.fill();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawIcon(ctx, iconName, urlX + 18, urlY + 11, 20, th.muted, 2);
  ctx.font = fontSpec('mono', 21, 600);
  ctx.fillStyle = th.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(url.slice(0, 52), urlX + 48, urlY + urlH / 2 + 1);

  if (badge) {
    const bTxt = badge.toLocaleUpperCase('tr-TR').slice(0, 18);
    ctx.font = fontSpec('mono', 18, 800);
    const bw = Math.max(94, ctx.measureText(bTxt).width + 32);
    drawRoundedRect(cardX + cardW - bw - 26, cardY + chromeH / 2 - 18, bw, 36, 999);
    ctx.fillStyle = th.badgeFill;
    ctx.fill();
    ctx.strokeStyle = th.badgeStroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = th.accent;
    ctx.textAlign = 'center';
    ctx.fillText(bTxt, cardX + cardW - bw / 2 - 26, cardY + chromeH / 2 + 1);
  }

  const padX = cardX + 76;
  const contentMaxW = cardW - 152;
  let curY = cardY + chromeH + 78;

  const titleT = easeOutCubic(clamp01((currentMs - 140) / 360));
  ctx.save();
  ctx.globalAlpha = titleT;
  const titleSize = fitFontSize(title, contentMaxW * 1.65, 56, 36, 800, 'display');
  ctx.font = fontSpec('display', titleSize, 800);
  const titleLines = wrapTextLines(title, contentMaxW).slice(0, 2);
  ctx.fillStyle = th.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  titleLines.forEach((ln, idx) => {
    ctx.fillText(ln, padX, curY + idx * (titleSize * 1.22));
  });
  curY += titleLines.length * (titleSize * 1.22) + 32;
  ctx.restore();

  if (body) {
    const bodyT = easeOutCubic(clamp01((currentMs - 260) / 380));
    ctx.save();
    ctx.globalAlpha = bodyT;
    ctx.font = fontSpec('body', 32, 500);
    const bodyLines = wrapTextLines(body, contentMaxW).slice(0, 3);
    ctx.fillStyle = th.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    bodyLines.forEach((ln, idx) => {
      ctx.fillText(ln, padX, curY + idx * 46);
    });
    curY += bodyLines.length * 46 + 24;
    ctx.restore();
  }

  const footerY = cardY + cardH - 102;
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 38);
  ctx.lineTo(cardX + cardW - 76, footerY - 38);
  ctx.stroke();

  if (metricPill) {
    const formattedPill = formatNumbersInText(cleanDisplayText(metricPill), _activeLang);
    const pillT = clamp01((currentMs - 440) / 380);
    if (pillT > 0.02) {
      const pop = easeOutBack(pillT, 1.35);
      ctx.save();
      ctx.globalAlpha = easeOutCubic(pillT);
      const pillFont = fitFontSize(formattedPill, contentMaxW - 90, 34, 22, 600, 'mono');
      ctx.font = fontSpec('mono', pillFont, 600);
      const pillW = Math.min(contentMaxW, Math.max(260, ctx.measureText(formattedPill).width + 96));
      const pillH = 68;
      const px = padX;
      const py = footerY - pillH / 2 + 12;

      ctx.translate(px + pillW / 2, py + pillH / 2);
      ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);
      ctx.translate(-(px + pillW / 2), -(py + pillH / 2));

      drawRoundedRect(px, py, pillW, pillH, 16);
      ctx.fillStyle = th.isLight ? 'rgba(196, 129, 18, 0.12)' : 'rgba(229, 169, 60, 0.14)';
      ctx.fill();
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      drawIcon(ctx, 'eye', px + 22, py + pillH / 2 - 14, 28, th.accent, 2.3);
      ctx.fillStyle = th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(formattedPill, px + 62, py + pillH / 2 + 1);
      ctx.restore();

      if (calloutStyle !== 'none') {
        const accentKind = calloutStyle === 'underline' ? 'underline' : 'hand_circle';
        drawEditorialAccent(
          accentKind,
          { cx: px + pillW / 2, cy: py + pillH / 2, w: pillW + 46, h: pillH + 30 },
          currentMs,
          720,
          { color: th.danger, seed: 91 }
        );
      }
    }
  }

  ctx.restore();
}

function drawSocialToast(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const pal = realisticUiKit.getUiTheme(th);
  const isTr = isTurkishProps(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const normT = clamp01(tSec / durSec);
  const introAlpha = easeOutCubic(clamp01(currentMs / 300));
  const defaultToasts = [
    { icon: 'bell', app: isTr ? 'MESAJLAR' : 'MESSAGES', title: isTr ? 'Yeni Bildirim' : 'New Update', subtitle: isTr ? 'Detayları kontrol edin.' : 'Check the details now.', value: '+1', tone: 'neutral' },
  ];
  const toasts = (Array.isArray(props.toasts) && props.toasts.length > 0 ? props.toasts : defaultToasts).slice(0, 3);
  const isSingle = toasts.length === 1;

  const cardW = isSingle ? 1240 : 1260;
  const cardH = isSingle ? 316 : toasts.length === 2 ? 226 : 194;
  const gap = 28;
  const totalH = toasts.length * cardH + (toasts.length - 1) * gap;
  const showKicker = props.showTopBadges === true && Boolean(props.kicker);
  const startY = (HEIGHT - totalH) / 2 + (showKicker ? 36 : 0);
  const cardX = (WIDTH - cardW) / 2;

  ctx.save();
  if (showKicker) {
    const anyNeg = toasts.some((t) => String(t?.tone || '').toLowerCase() === 'negative');
    realisticUiKit.drawStatusPill(ctx, WIDTH / 2, Math.max(108, startY - 68), smartUpper(cleanDisplayText(props.kicker)), {
      theme: th.isLight,
      variant: anyNeg ? 'danger' : 'amber',
      align: 'center',
      fontSize: 18,
      pulseT: anyNeg ? tSec : undefined,
    });
  }

  const beatStepMs = Math.min(340, Math.max(180, (durationMs * 0.34) / Math.max(1, toasts.length)));

  toasts.forEach((toast, idx) => {
    const st = staggerProgress(tSec, idx, 0.10, beatStepMs / 1000, 0.42, 42);
    if (st.alpha <= 0.01) return;
    const alpha = st.alpha;
    const pop = st.pop;
    const slideY = st.y;

    const tone = ['positive', 'negative', 'neutral'].includes(String(toast?.tone || '').toLowerCase())
      ? String(toast.tone).toLowerCase()
      : 'neutral';
    const isNeg = tone === 'negative';
    const isPos = tone === 'positive';
    const toneColor = isPos ? pal.sage : isNeg ? pal.danger : pal.amber;
    const toneVariant = isPos ? 'sage' : isNeg ? 'danger' : 'amber';

    // Mid-scene living emphasis pulse so 5-6s notification scenes stay dynamic
    const midBeat = clamp01((normT - 0.34) / 0.24);
    const midEase = midBeat * midBeat * (3 - 2 * midBeat);
    const liveScale = isSingle ? lerp(0.94 + 0.06 * pop, 1.028, midEase * 0.65) : 0.93 + 0.07 * pop;

    const cy = startY + idx * (cardH + gap) + slideY;
    const iconName = sanitizeIconName(toast?.icon || 'bell', 'bell');
    const appLabel = smartUpper(cleanDisplayText(toast?.app || (isTr ? 'MESAJLAR' : 'MESSAGES')));
    const titleStr = cleanDisplayText(toast?.title || '');
    const subStr = cleanDisplayText(toast?.subtitle || '');
    const valStr = cleanDisplayText(toast?.value || '');
    const timeAgo = cleanDisplayText(toast?.timeAgo || (isTr ? 'şimdi' : 'now'));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(WIDTH / 2, cy + cardH / 2);
    ctx.scale(liveScale, liveScale);
    ctx.translate(-WIDTH / 2, -(cy + cardH / 2));

    // Authentic elevated OS glass/matte notification surface (ZERO red wireframe box!)
    realisticUiKit.drawElevatedSurface(ctx, cardX, cy, cardW, cardH, {
      theme: th.isLight,
      radius: 28,
      shadowStrength: isNeg ? 1.25 : 1.0,
      surfaceTop: isNeg
        ? th.isLight
          ? '#FFFBF9'
          : '#21181C'
        : undefined,
      surfaceBottom: isNeg
        ? th.isLight
          ? '#FDF4F2'
          : '#171317'
        : undefined,
      borderColor: isNeg ? pal.dangerBorder : pal.borderStrong,
      borderWidth: isNeg ? 1.5 : 1.2,
      accentBarColor: toneColor,
      accentBarWidth: 6,
    });

    // Left authentic squircle OS app icon (gradient fill + crisp white Lucide vector icon)
    const iconBoxSize = isSingle ? 92 : 76;
    const iconBoxX = cardX + 44;
    const iconBoxY = cy + (isSingle ? 46 : Math.round((cardH - iconBoxSize) / 2));
    const iconR = Math.round(iconBoxSize * 0.24);
    const iconGrad = ctx.createLinearGradient(iconBoxX, iconBoxY, iconBoxX, iconBoxY + iconBoxSize);
    if (isNeg) {
      iconGrad.addColorStop(0, '#E05656');
      iconGrad.addColorStop(1, '#B33232');
    } else if (isPos) {
      iconGrad.addColorStop(0, '#4A9E79');
      iconGrad.addColorStop(1, '#2E6F53');
    } else {
      iconGrad.addColorStop(0, '#E0A432');
      iconGrad.addColorStop(1, '#B27A18');
    }
    drawRoundedRect(iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, iconR);
    ctx.fillStyle = iconGrad;
    ctx.fill();
    const icGlyph = Math.round(iconBoxSize * 0.46);
    drawIcon(
      ctx,
      iconName,
      iconBoxX + Math.round((iconBoxSize - icGlyph) / 2),
      iconBoxY + Math.round((iconBoxSize - icGlyph) / 2),
      icGlyph,
      '#FFFFFF',
      2.3
    );

    const textX = iconBoxX + iconBoxSize + 32;
    const rightPad = 42;

    // Top row: Sender/App name left + timestamp right
    const topRowY = cy + (isSingle ? 52 : 38);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = fontSpec('mono', isSingle ? 19 : 17, 600);
    ctx.fillStyle = toneColor;
    ctx.fillText(appLabel.slice(0, 28), textX, topRowY);

    ctx.textAlign = 'right';
    ctx.font = fontSpec('body', isSingle ? 18 : 16, 500);
    ctx.fillStyle = pal.muted;
    ctx.fillText(timeAgo, cardX + cardW - rightPad, topRowY);

    // Value status pill (V4.2 Clean Canvas: suppress synthetic slide warning pills like DİKKAT/UYARI/ALERT when showTopBadges !== true!)
    const isSyntheticAlertPill = /^(?:DİKKAT|UYARI|ALERT|WARNING|CAUTION|KRİTİK|ANALİZ|ÖZET|TAMAM|DONE|LIVE|BUG REPORT|TEKNİK HATA)$/iu.test(
      valStr.trim()
    );
    const shouldShowValPill = Boolean(valStr) && (props.showTopBadges === true || !isSyntheticAlertPill);
    let reservedRight = rightPad;
    if (shouldShowValPill) {
      const pillFs = isSingle ? 24 : 20;
      const pillH = isSingle ? 52 : 44;
      const pillX = cardX + cardW - rightPad;
      const pillY = isSingle ? cy + cardH - 58 : cy + cardH / 2 + 12;
      ctx.save();
      if (isSingle && midEase > 0.02) {
        const pulseSc = 1 + 0.05 * midEase;
        ctx.translate(pillX - 60, pillY);
        ctx.scale(pulseSc, pulseSc);
        ctx.translate(-(pillX - 60), -pillY);
      }
      const pillDims = realisticUiKit.drawStatusPill(ctx, pillX, pillY, valStr, {
        theme: th.isLight,
        variant: toneVariant,
        align: 'right',
        fontSize: pillFs,
        height: pillH,
        padX: 20,
        pulseT: isNeg ? tSec : undefined,
      });
      ctx.restore();
      if (!isSingle) reservedRight = pillDims.width + rightPad + 24;
    }

    const textMaxW = cardW - (textX - cardX) - reservedRight;

    // Bold notification headline
    const tSize = fitFontSize(titleStr, textMaxW, isSingle ? 40 : 32, 24, 700, 'body');
    ctx.font = fontSpec('body', tSize, 700);
    ctx.fillStyle = pal.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleY = isSingle ? cy + 106 : cy + (subStr ? 84 : cardH * 0.56);
    ctx.fillText(titleStr, textX, titleY);

    // Wrapped 2-line rich notification body (never a cramped single-line stub!)
    if (subStr) {
      const sSize = isSingle ? 28 : 22;
      ctx.font = fontSpec('body', sSize, 400);
      ctx.fillStyle = th.isLight ? '#374151' : '#C9D0DA';
      const subLines = wrapTextLines(subStr, isSingle ? cardW - (textX - cardX) - 220 : textMaxW).slice(0, isSingle ? 3 : 2);
      const lineH = Math.round(sSize * 1.38);
      const subStartY = isSingle ? cy + 162 : cy + 126;
      subLines.forEach((ln, li) => {
        ctx.fillText(ln, textX, subStartY + li * lineH);
      });
    }

    // Subtle bottom interaction hint bar for single notification card
    if (isSingle && isNeg) {
      const barY = cy + cardH - 58;
      ctx.font = fontSpec('mono', 17, 500);
      ctx.fillStyle = lerp(0.55, 0.95, midEase) > 0.7 ? pal.iosBlue : pal.muted;
      ctx.textAlign = 'left';
      ctx.fillText(
        isTr ? 'Onaylamak için bağlantıya dokunun →' : 'Tap link to confirm delivery →',
        textX,
        barY
      );
    }

    ctx.restore();
  });

  ctx.restore();
}

/**
 * Template: quote_card (Clean Editorial Pull-Quote Card — Zero Word-Chopping)
 * Props: { kicker, quote, highlightWord, attribution, icon, theme }
 */
function drawQuoteCard(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const intro = enterBlock(currentMs / 1000, 0, 0.38, 22);
  const quote = formatNumbersInText(cleanDisplayText(props.quote || props.text || 'Clarity beats complexity.'), _activeLang);
  const rawKicker = props.showTopBadges === true ? cleanDisplayText(props.kicker || '') : '';
  const localizedKicker = rawKicker ? localizeLabel(rawKicker, props) : '';
  const kicker = isStoryToneProps(props) && isCorporateBadgeForStory(localizedKicker) ? '' : localizedKicker;
  const rawAttr = cleanDisplayText(props.attribution || '');
  const GENERIC_ATTRS = new Set([
    'yazar', 'author', 'temel ilke', 'core principle', 'anonim', 'anonymous', 'unknown',
    'editör', 'editor', 'kaynak', 'source', 'not', 'note',
    'forensic insight', 'editorial insight', 'system insight', 'key insight', 'analysis', 'analiz', 'adli analiz',
  ]);
  const attribution =
    props.showTopBadges !== true || GENERIC_ATTRS.has(rawAttr.toLocaleLowerCase('tr-TR'))
      ? ''
      : rawAttr;
  const highlightWord = formatNumbersInText(cleanDisplayText(props.highlightWord || ''), _activeLang);

  // V3.9 Mobile-First Frameless Editorial Quote Layout (zero heavy center box, wide 1600px safe canvas, 68-96px display!)
  const padX = 160;
  const maxTextW = WIDTH - padX * 2 - 48;
  const qWords = quote.split(/\s+/).filter(Boolean).length;
  let fontSize = qWords <= 5 && quote.length <= 36 ? 96 : quote.length > 98 ? 68 : quote.length > 70 ? 76 : quote.length > 46 ? 84 : 92;
  const quoteSentences = quote
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const useProgressiveQuote = quoteSentences.length >= 2 && quoteSentences.length <= 4;
  let lines = [];
  let lineSentenceIdx = [];
  const buildWrappedQuoteLines = () => {
    lines = [];
    lineSentenceIdx = [];
    if (useProgressiveQuote) {
      quoteSentences.forEach((sent, sIdx) => {
        const sLines = wrapTextLines(sent, maxTextW);
        sLines.forEach((sl) => {
          lines.push(sl);
          lineSentenceIdx.push(sIdx);
        });
      });
    } else {
      lines = wrapTextLines(quote, maxTextW);
      lineSentenceIdx = lines.map(() => 0);
    }
  };
  ctx.font = fontSpec('display', fontSize, 600);
  buildWrappedQuoteLines();
  while (lines.length > 4 && fontSize > 58) {
    fontSize -= 4;
    ctx.font = fontSpec('display', fontSize, 600);
    buildWrappedQuoteLines();
  }
  lines = lines.slice(0, 4);
  lineSentenceIdx = lineSentenceIdx.slice(0, lines.length);
  const lineH = Math.round(fontSize * 1.26);
  const blockH = lines.length * lineH;
  const cardX = padX - 40;
  const cardW = WIDTH - (padX - 40) * 2;
  const cardH = Math.max(360, blockH + 170);
  const cardY = Math.max(110, (HEIGHT - cardH) / 2 - 36) + intro.y;

  ctx.save();
  ctx.globalAlpha = intro.alpha;

  // Clean frameless left editorial accent spine only (no outer border rectangle box)
  drawRoundedRect(cardX, cardY + 24, 9, cardH - 48, 5);
  ctx.fillStyle = th.accent;
  ctx.fill();

  // Subtle decorative quotation mark anchored cleanly top-right
  ctx.fillStyle = th.isLight ? 'rgba(196, 129, 18, 0.14)' : 'rgba(229, 169, 60, 0.15)';
  ctx.font = fontSpec('display', 150, 700);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.fillText('“', cardX + cardW - 12, cardY - 6);

  if (kicker) {
    ctx.font = fontSpec('mono', 24, 600);
    ctx.fillStyle = th.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const kickerUpper = smartUpper(kicker);
    ctx.fillText(kickerUpper, padX + 18, cardY + 46);
  }

  const textStartY = cardY + (kicker ? 124 : 88);
  const hlLower = highlightWord.toLowerCase();
  const baseQuoteFont = fontSpec('display', fontSize, 600);
  const italicQuoteFont = fontSpec('display', fontSize, 700, 'italic');
  ctx.font = baseQuoteFont;
  const quoteContigSpans = hlLower ? findContiguousHighlightSpans(ctx, lines, highlightWord) : [];
  const quoteSpanByLine = new Map(quoteContigSpans.map((sp) => [sp.lineIdx, sp]));

  lines.forEach((ln, idx) => {
    const st = staggerProgress(currentMs / 1000, idx, 0.06, 0.12, 0.30, 14);
    const sIdx = lineSentenceIdx[idx] ?? 0;
    const prog = useProgressiveQuote
      ? computeProgressiveLineAlpha(sIdx, quoteSentences.length, currentMs / 1000, durationMs / 1000, props._sceneWords)
      : { alpha: Math.max(0.28, st.alpha), isActive: true };
    const ly = textStartY + idx * lineH + st.y;
    ctx.save();
    ctx.globalAlpha = intro.alpha * prog.alpha;
    ctx.font = baseQuoteFont;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const targetForLine = quoteSpanByLine.get(idx)?.sliceText || '';
    const run = measureItalicHighlightRun(ctx, ln, targetForLine, baseQuoteFont, italicQuoteFont);

    let quoteHlTextCol = null;
    if (run.matched) {
      const bx = padX + 18 + run.beforeW;
      const bw = run.targetW;
      const wipeP = drawStroke(currentMs / 1000, 0.30, 0.42);
      drawHighlighterStroke(
        bx - 8,
        ly - fontSize * 0.46,
        bw + 16,
        fontSize * 0.94,
        wipeP,
        th.isLight ? 'rgba(245, 158, 11, 0.26)' : 'rgba(255, 190, 66, 0.20)',
        { isLight: th.isLight, radius: 8 }
      );
      if (!th.isLight) quoteHlTextCol = '#FFF6E0';
    }

    ctx.fillStyle = th.text;
    drawItalicHighlightRun(ctx, run, padX + 18, ly, 'left', baseQuoteFont, italicQuoteFont, quoteHlTextCol);
    ctx.restore();
  });

  if (attribution && smartUpper(attribution) !== smartUpper(kicker)) {
    ctx.font = fontSpec('mono', 24, 500);
    ctx.fillStyle = th.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`— ${attribution}`, padX + 18, textStartY + lines.length * lineH + 22);
  }

  ctx.restore();

  // Animated lower-third footer cleanly below the quote card
  drawCardFooter(ctx, rc, {
    props,
    th,
    currentMs,
    durationMs,
    contentBottomY: cardY + cardH + 14,
    zoneLeft: cardX + 120,
    zoneRight: cardX + cardW - 120,
    zoneBottom: HEIGHT - 54,
    insideCard: false,
  });
}

/**
 * MVP 2D Sheep Mascot Overlay Layer (Corner-anchored, 0.25s ease-out bottom slide-in + settle,
 * stationary hold, optional editorial Rough.js margin note — never a comic speech bubble).
 */
function drawMascotOverlay(props, currentMs, durationMs) {
  const m = props?.mascot;
  if (!m || typeof m !== 'object') return;
  const pose = String(m.pose || 'none').trim().toLowerCase();
  if (!pose || pose === 'none' || !MASCOT_POSE_FILES[pose]) return;

  const img = loadedMascots.get(pose);
  if (!img || !img.naturalWidth || !img.naturalHeight) return;

  const enterDelayMs = Math.max(0, Number(m.enterDelaySec ?? 0.25) * 1000);
  if (currentMs < enterDelayMs) return;

  // Gentle 0.25s bottom-up slide-in with tiny settle, then strictly stationary
  const slideRaw = clamp01((currentMs - enterDelayMs) / 250);
  const slideSettle = easeOutBack(slideRaw, 0.55);
  const alphaIn = easeOutCubic(clamp01((currentMs - enterDelayMs) / 180));
  if (alphaIn <= 0.01) return;

  const anchor = String(m.anchor || 'bottom-right').trim().toLowerCase() === 'bottom-left' ? 'bottom-left' : 'bottom-right';
  const isLeft = anchor === 'bottom-left';
  const scale = Math.max(0.18, Math.min(0.44, Number(m.scale) || 0.32));

  const drawH = Math.round(HEIGHT * scale);
  const drawW = Math.round(drawH * (img.naturalWidth / img.naturalHeight));
  const marginX = 36;
  const baseBottomY = HEIGHT - 12;
  const x = isLeft ? marginX : WIDTH - marginX - drawW;
  const yOffset = (1 - slideSettle) * (drawH * 0.42 + 48);
  const y = baseBottomY - drawH + yOffset;

  const th = getThemePalette(props);
  const isChroma = Boolean(props?.chromaGreen || props?.backgroundMode === 'chroma_green');
  const isAlertPose = pose === 'panic' || pose === 'fleeced';
  const noteAccent = isAlertPose ? COLORS.danger : COLORS.amber;

  ctx.save();
  ctx.globalAlpha = alphaIn;

  // Draw crisp 2D sheep (flip curious pose horizontally if anchored bottom-right so it points inward toward the graphic)
  const flipH = pose === 'curious' && !isLeft;
  ctx.save();
  if (!isChroma) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (flipH) {
    ctx.translate(x + drawW, y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(img, x, y, drawW, drawH);
  }
  clearShadow();
  ctx.restore();

  // Optional Editorial Margin Note (max 5 words — thin Rough.js framed margin annotation, NOT a speech bubble)
  const rawNote = String(m.note || '').replace(/\s+/g, ' ').trim();
  if (rawNote) {
    const words = rawNote.split(' ').slice(0, 5);
    const noteText = words.join(' ');
    const noteDelayMs = enterDelayMs + 180;
    const noteT = clamp01((currentMs - noteDelayMs) / 240);
    const noteAlpha = easeOutCubic(noteT);
    if (noteAlpha > 0.01) {
      const noteYShift = (1 - easeOutCubic(noteT)) * 12;
      ctx.save();
      ctx.globalAlpha = alphaIn * noteAlpha;
      ctx.font = fontSpec('body', 23, 700);
      const textW = ctx.measureText(noteText).width;
      const padX = 20;
      const boxW = Math.min(360, Math.max(120, textW + padX * 2));
      const boxH = 48;

      // Position neatly above the sheep's head, nudged slightly inward so it stays inside 1920x1080 safe frame
      const idealCx = x + drawW / 2 + (isLeft ? 18 : -18);
      const boxX = Math.max(32, Math.min(WIDTH - 32 - boxW, idealCx - boxW / 2));
      const boxY = Math.max(42, y - boxH - 20 + noteYShift);

      // Subtle paper/slate editorial margin tag
      ctx.fillStyle = th.isLight ? 'rgba(242, 239, 233, 0.96)' : 'rgba(18, 19, 22, 0.92)';
      drawRoundedRect(boxX, boxY, boxW, boxH, 6);
      ctx.fill();

      // Thin Rough.js hand-drawn editorial border + bottom accent underline
      const borderStroke = th.isLight ? 'rgba(18, 19, 22, 0.42)' : 'rgba(242, 239, 233, 0.34)';
      if (rc) {
        rc.rectangle(boxX, boxY, boxW, boxH, {
          stroke: borderStroke,
          strokeWidth: 1.8,
          roughness: 1.25,
          seed: 73,
        });
        rc.line(boxX + 10, boxY + boxH - 4, boxX + boxW - 10, boxY + boxH - 4, {
          stroke: noteAccent,
          strokeWidth: 3.2,
          roughness: 1.35,
          seed: 79,
        });
        // Small editorial margin tick connecting note down toward sheep
        const tickX = Math.max(boxX + 24, Math.min(boxX + boxW - 24, x + drawW / 2));
        rc.line(tickX, boxY + boxH + 3, tickX + (isLeft ? -4 : 4), boxY + boxH + 15, {
          stroke: noteAccent,
          strokeWidth: 2.2,
          roughness: 1.1,
          seed: 83,
        });
      } else {
        ctx.strokeStyle = borderStroke;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.fillStyle = noteAccent;
        ctx.fillRect(boxX + 10, boxY + boxH - 5, boxW - 20, 3);
      }

      // Crisp note typography
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = th.isLight ? '#121316' : COLORS.paper;
      const fittedSize = fitFontSize(noteText, boxW - 24, 23, 16, 700, 'body');
      ctx.font = fontSpec('body', fittedSize, 700);
      ctx.fillText(noteText, boxX + boxW / 2, boxY + boxH / 2 - 2);
      ctx.restore();
    }
  }

  ctx.restore();
}

// ============================================================================
// PHASE 4A: 5 CHANNEL-CORE DOCUMENTARY TEMPLATES
// (claim_autopsy, document_forensics, chat_thread, causal_chain, fork_path)
// ============================================================================

function computeMicroShake(tSec, triggerSec, durationSec = 0.24, ampPx = 2.2) {
  const dt = tSec - triggerSec;
  if (dt < 0 || dt > durationSec) return { dx: 0, dy: 0 };
  const decay = 1 - clamp01(dt / durationSec);
  const dx = Math.sin(dt * 95) * ampPx * decay;
  const dy = Math.cos(dt * 120) * (ampPx * 0.75) * decay;
  return { dx, dy };
}

function drawRoughStamp(label, cx, cy, angleRad, color, tSec, triggerSec, baseSeed) {
  const raw = clamp01((tSec - triggerSec) / 0.28);
  if (raw <= 0.005) return;
  const p = resolveEase('expo.out')(raw);
  const scale = lerp(1.45, 1.0, p);
  const alpha = clamp01(raw * 2.2);
  const cleanLabel = cleanDisplayText(clipTextAtWord(label || 'UNVERIFIED', 22)).toUpperCase();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;

  ctx.font = fontSpec('mono', 34, 900);
  const textW = Math.min(400, ctx.measureText(cleanLabel).width);
  const boxW = Math.max(210, textW + 58);
  const boxH = 74;

  drawRoundedRect(-boxW / 2, -boxH / 2, boxW, boxH, 10);
  ctx.fillStyle =
    color === '#E5A93C'
      ? 'rgba(229, 169, 60, 0.14)'
      : color === '#2EAD6B'
        ? 'rgba(46, 173, 107, 0.14)'
        : 'rgba(217, 56, 41, 0.15)';
  ctx.fill();

  if (rc) {
    const outerD = rc.generator.rectangle(-boxW / 2, -boxH / 2, boxW, boxH, {
      stroke: color,
      strokeWidth: 4,
      roughness: 1.45,
      seed: boilSeed(baseSeed, tSec, 8),
    });
    const innerD = rc.generator.rectangle(-boxW / 2 + 7, -boxH / 2 + 7, boxW - 14, boxH - 14, {
      stroke: color,
      strokeWidth: 1.6,
      roughness: 1.1,
      seed: baseSeed + 5,
    });
    drawOnDrawable(ctx, rc, outerD, clamp01(raw * 1.4), { stroke: color, strokeWidth: 4 });
    drawOnDrawable(ctx, rc, innerD, clamp01(raw * 1.4), { stroke: color, strokeWidth: 1.6 });
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
  }

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = fitFontSize(cleanLabel, boxW - 36, 34, 22, 900, 'mono');
  ctx.font = fontSpec('mono', fs, 900);
  ctx.fillText(cleanLabel, 0, 2);
  ctx.restore();
}

function drawClaimAutopsy(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const kicker = localizeLabel(props.kicker || '', props);
  const claim = cleanDisplayText(clipTextAtWord(props.claim || 'Every viral claim falls apart under inspection.', 120));
  const rawParts =
    Array.isArray(props.parts) && props.parts.length >= 2
      ? props.parts.slice(0, 4)
      : [
          { text: 'Headline promise', verdict: 'shaky', note: 'Missing context' },
          { text: 'Verified numbers', verdict: 'missing', note: 'Zero source data' },
        ];
  const finalStamp = smartUpper(localizeLabel(props.finalStamp || 'UNVERIFIED', props));

  const partBeats = rawParts.map((pt, idx) =>
    resolveBeatTime(props, pt?.at, 0.16 + idx * (0.48 / Math.max(2, rawParts.length)), durSec)
  );
  const lastPartBeat = partBeats[partBeats.length - 1] || durSec * 0.55;
  const stampBeat = Math.min(durSec * 0.80, Math.max(durSec * 0.68, lastPartBeat + 0.32));
  const shake = computeMicroShake(tSec, stampBeat, 0.22, 2.4);

  const headIn = enterBlock(tSec, 0.02, 0.38, 22);

  ctx.save();
  ctx.translate(shake.dx, shake.dy);

  if (isTransparent) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha * 0.92;
    drawRoundedRect(100, 68, WIDTH - 200, HEIGHT - 136, 28);
    ctx.fillStyle = th.isLight ? 'rgba(246, 243, 237, 0.94)' : 'rgba(18, 19, 22, 0.92)';
    ctx.fill();
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (kicker) {
    drawEditorialKicker(kicker, th, headIn.alpha, 102, 'search');
  }

  const claimTopY = kicker ? 156 : 122;
  const claimMaxW = 1480;
  let claimFs = claim.length > 78 ? 44 : claim.length > 52 ? 52 : 58;
  ctx.font = fontSpec('display', claimFs, 700);
  let claimLines = wrapTextLines(`“${claim}”`, claimMaxW).slice(0, 2);
  if (claimLines.length >= 2 && claimFs > 50) {
    claimFs = 48;
    ctx.font = fontSpec('display', claimFs, 700);
    claimLines = wrapTextLines(`“${claim}”`, claimMaxW).slice(0, 2);
  }
  const claimLineH = Math.round(claimFs * 1.24);
  const claimBlockBottom = claimTopY + claimLines.length * claimLineH;

  ctx.save();
  ctx.globalAlpha = headIn.alpha;
  ctx.fillStyle = th.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  claimLines.forEach((ln, li) => {
    ctx.fillText(ln, WIDTH / 2, claimTopY + headIn.y * 0.5 + li * claimLineH);
  });
  ctx.restore();

  const ruleY = claimBlockBottom + 24;
  const ruleP = drawStroke(tSec, 0.14, 0.42);
  if (rc && ruleP > 0.01) {
    const r1 = rc.generator.line(180, ruleY, WIDTH - 180, ruleY, {
      stroke: th.isLight ? 'rgba(20,21,24,0.34)' : 'rgba(242,239,233,0.28)',
      strokeWidth: 2.2,
      roughness: 1.0,
      seed: _activeSceneSeed + 11,
    });
    drawOnDrawable(ctx, rc, r1, ruleP, {
      stroke: th.isLight ? 'rgba(20,21,24,0.34)' : 'rgba(242,239,233,0.28)',
      strokeWidth: 2.2,
    });
  }

  const listTop = ruleY + 34;
  const listBottom = 860;
  const availH = Math.max(320, listBottom - listTop);
  const n = rawParts.length;
  const rowGap = n >= 4 ? 16 : 22;
  const rowH = Math.min(148, Math.floor((availH - rowGap * (n - 1)) / n));
  const rowX = 165;
  const rowW = WIDTH - 330;

  const isTr = isTurkishProps(props);
  const VERDICT_META = {
    holds: { color: '#2EAD6B', bg: 'rgba(46, 173, 107, 0.12)', tag: isTr ? 'DOĞRU' : 'HOLDS' },
    shaky: { color: '#E5A93C', bg: 'rgba(229, 169, 60, 0.14)', tag: isTr ? 'ZAYIF' : 'SHAKY' },
    false: { color: '#D93829', bg: 'rgba(217, 56, 41, 0.14)', tag: isTr ? 'YANLIŞ' : 'FALSE' },
    missing: { color: '#9A9DA6', bg: 'rgba(154, 157, 166, 0.13)', tag: isTr ? 'EKSİK' : 'MISSING' },
  };

  rawParts.forEach((part, idx) => {
    const beatT = partBeats[idx];
    const rowIn = enterBlock(tSec, beatT, 0.34, 24);
    if (rowIn.alpha <= 0.01) return;

    const verdictKey = VERDICT_META[String(part?.verdict || '').toLowerCase()]
      ? String(part.verdict).toLowerCase()
      : 'shaky';
    const vm = VERDICT_META[verdictKey];
    const ry = listTop + idx * (rowH + rowGap) + rowIn.y;
    const partText = cleanDisplayText(clipTextAtWord(part?.text || `Point ${idx + 1}`, 54));
    const partNote = cleanDisplayText(clipTextAtWord(part?.note || '', 38));

    ctx.save();
    ctx.globalAlpha = rowIn.alpha;
    drawEditorialCardSurface(rowX, ry, rowW, rowH, 16, th, {
      borderColor: verdictKey === 'false' ? vm.color : verdictKey === 'shaky' ? vm.color : undefined,
      borderWidth: verdictKey === 'false' || verdictKey === 'shaky' ? 1.8 : 1.25,
    });

    const markP = drawStroke(tSec, beatT + 0.12, 0.36);
    if (rc && markP > 0.01) {
      const bracketPts = [
        [rowX + 26, ry + 16],
        [rowX + 12, ry + 16],
        [rowX + 12, ry + rowH - 16],
        [rowX + 26, ry + rowH - 16],
      ];
      const bDrawable = rc.generator.linearPath(bracketPts, {
        stroke: vm.color,
        strokeWidth: 4,
        roughness: 1.15,
        seed: _activeSceneSeed + 31 + idx * 7,
      });
      drawOnDrawable(ctx, rc, bDrawable, markP, { stroke: vm.color, strokeWidth: 4 });
    }

    const iconBoxX = rowX + 52;
    const iconBoxY = ry + rowH / 2;
    const iconSize = Math.min(54, rowH - 36);
    if (verdictKey === 'missing') {
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = vm.color;
      ctx.lineWidth = 2.4;
      drawRoundedRect(iconBoxX, iconBoxY - iconSize / 2, iconSize, iconSize, 10);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = vm.color;
      ctx.font = fontSpec('mono', Math.round(iconSize * 0.62), 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', iconBoxX + iconSize / 2, iconBoxY + 2);
      ctx.restore();
    } else {
      drawRoundedRect(iconBoxX, iconBoxY - iconSize / 2, iconSize, iconSize, 12);
      ctx.fillStyle = vm.bg;
      ctx.fill();
      if (verdictKey === 'holds' && rc && markP > 0.01) {
        const chk = rc.generator.linearPath(
          [
            [iconBoxX + iconSize * 0.22, iconBoxY + 2],
            [iconBoxX + iconSize * 0.44, iconBoxY + iconSize * 0.24],
            [iconBoxX + iconSize * 0.80, iconBoxY - iconSize * 0.22],
          ],
          { stroke: vm.color, strokeWidth: 4.2, roughness: 0.9, seed: _activeSceneSeed + 70 + idx }
        );
        drawOnDrawable(ctx, rc, chk, markP, { stroke: vm.color, strokeWidth: 4.2 });
      } else if (verdictKey === 'false') {
        drawIcon(ctx, 'x', iconBoxX + iconSize * 0.2, iconBoxY - iconSize * 0.3, iconSize * 0.6, vm.color, 2.8);
      } else {
        drawIcon(ctx, 'alert', iconBoxX + iconSize * 0.2, iconBoxY - iconSize * 0.3, iconSize * 0.6, vm.color, 2.5);
      }
    }

    const textLeft = iconBoxX + iconSize + 28;
    const rightColW = partNote ? 420 : 180;
    const textMaxW = rowW - (textLeft - rowX) - rightColW - 36;
    const pFs = fitFontSize(partText, textMaxW, rowH >= 120 ? 34 : 28, 22, 700, 'body');
    ctx.font = fontSpec('body', pFs, 700);
    ctx.fillStyle = verdictKey === 'false' ? th.muted : th.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(partText, textLeft, iconBoxY);
    const measuredPartW = Math.min(textMaxW, ctx.measureText(partText).width);

    const accentP = drawStroke(tSec, beatT + 0.22, 0.34);
    if (rc && accentP > 0.01) {
      if (verdictKey === 'false') {
        const strikeD = rc.generator.line(textLeft - 6, iconBoxY + 2, textLeft + measuredPartW + 10, iconBoxY - 1, {
          stroke: vm.color,
          strokeWidth: 4.5,
          roughness: 1.4,
          seed: boilSeed(_activeSceneSeed + 111 + idx * 13, tSec, 8),
        });
        drawOnDrawable(ctx, rc, strikeD, accentP, { stroke: vm.color, strokeWidth: 4.5 });
      } else if (verdictKey === 'shaky') {
        const wavePts = [];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const wx = textLeft + (measuredPartW * s) / steps;
          const wy = iconBoxY + pFs * 0.54 + (s % 2 === 0 ? -4 : 4);
          wavePts.push([wx, wy]);
        }
        const waveD = rc.generator.curve(wavePts, {
          stroke: vm.color,
          strokeWidth: 3.4,
          roughness: 1.15,
          seed: boilSeed(_activeSceneSeed + 151 + idx * 13, tSec, 8),
        });
        drawOnDrawable(ctx, rc, waveD, accentP, { stroke: vm.color, strokeWidth: 3.4 });
      }
    }

    const rightEdge = rowX + rowW - 28;
    const pillH = 34;
    ctx.font = fontSpec('mono', 18, 800);
    const pillW = Math.max(106, ctx.measureText(vm.tag).width + 32);
    const pillY = partNote ? ry + Math.max(14, rowH * 0.22 - pillH / 2) : iconBoxY - pillH / 2;
    drawRoundedRect(rightEdge - pillW, pillY, pillW, pillH, 999);
    ctx.fillStyle = vm.bg;
    ctx.fill();
    ctx.strokeStyle = vm.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = vm.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vm.tag, rightEdge - pillW / 2, pillY + pillH / 2 + 1);

    if (partNote) {
      const noteFs = fitFontSize(partNote, rightColW - 12, 23, 17, 600, 'body');
      ctx.font = fontSpec('body', noteFs, 600);
      ctx.fillStyle = th.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(partNote, rightEdge, ry + rowH * 0.70);
    }

    ctx.restore();
  });

  const stampColor = /UNVERIFIED|DOĞRULANMADI|FALSE|YANLIŞ|FAKE|DEBUNK|WRONG|REJECT/i.test(finalStamp)
    ? '#D93829'
    : /\b(VERIFIED|DOĞRULANDI|TRUE|CONFIRMED|HOLDS)\b/i.test(finalStamp)
      ? '#2EAD6B'
      : /PARTIAL|KISMİ|SHAKY|MIXED/i.test(finalStamp)
        ? '#E5A93C'
        : '#D93829';
  drawRoughStamp(finalStamp, 1525, 938, (-7 * Math.PI) / 180, stampColor, tSec, stampBeat, _activeSceneSeed + 401);

  ctx.restore();
}

function drawDocumentForensics(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);

  const isTrDoc = isTurkishProps(props);
  let rawDocType = cleanDisplayText(props.docType || (isTrDoc ? 'BELGE KESİTİ' : 'DOCUMENT EXCERPT'));
  const combinedDocContext = `${props.title || ''} ${Array.isArray(props.lines) ? props.lines.join(' ') : ''}`;
  if (/^email$/i.test(rawDocType) && /(sms|mesaj|bildirim|kargo|link|telefon|whatsapp)/iu.test(combinedDocContext)) {
    rawDocType = isTrDoc ? 'SMS BİLDİRİMİ' : 'SMS MESSAGE';
  }
  const docType = smartUpper(localizeLabel(rawDocType, props));
  const title = cleanDisplayText(clipTextAtWord(props.title || (isTrDoc ? 'Kayıt Kesiti' : 'Internal Record'), 52));
  const lines =
    Array.isArray(props.lines) && props.lines.length > 0
      ? props.lines.slice(0, 6).map((l) => cleanDisplayText(clipTextAtWord(l, 72)))
      : [
          'Clause 4.2: Usage metrics are estimated automatically.',
          'Section 5.1: Output data is logged per session.',
          'Notice: Manual verification is required before release.',
        ];
  const rawMarks =
    Array.isArray(props.marks) && props.marks.length > 0
      ? props.marks.slice(0, 3)
      : [{ lineIndex: 0, type: 'highlight', note: isTrDoc ? 'Kritik madde' : 'Key clause' }];
  const stamp = smartUpper(localizeLabel(cleanDisplayText(props.stamp || ''), props));

  const markBeats = rawMarks.map((m, idx) =>
    resolveBeatTime(props, m?.at, 0.20 + idx * (0.50 / Math.max(1, rawMarks.length)), durSec)
  );

  const docX = 215;
  const docW = 1000;
  const headerH = 136;
  const lineSpacing = lines.length <= 2 ? 84 : Math.min(84, Math.floor(470 / Math.max(3, lines.length)));
  // V4.3.1 Dynamic cream paper height based on real line count (balanced padding, vertically centered)
  const docH = Math.max(380, Math.min(824, Math.round(headerH + 92 + lines.length * lineSpacing + (stamp ? 116 : 68))));
  const docY = Math.round((HEIGHT - docH) / 2);
  const lineStartY = docY + headerH + 82;

  let focusZoom = 1.0;
  let focusY = HEIGHT / 2;
  for (let i = 0; i < rawMarks.length; i++) {
    const bT = markBeats[i];
    if (tSec >= bT) {
      const zp = resolveEase('power2.inOut')(clamp01((tSec - bT) / 0.52));
      const targetIdx = Math.max(0, Math.min(lines.length - 1, Number(rawMarks[i]?.lineIndex) || 0));
      const targetLineY = lineStartY + targetIdx * lineSpacing;
      focusZoom = lerp(focusZoom, 1.14, zp);
      focusY = lerp(focusY, targetLineY, zp);
    }
  }

  const pageIn = enterBlock(tSec, 0.02, 0.40, 26);

  ctx.save();
  // Clamp zoom anchor so tilted left page edge NEVER clips < 90px and right note box stays inside 1830px!
  const zoomAnchorX = 760;
  const zoomAnchorY = Math.max(340, Math.min(720, focusY));
  const safeLeftAfterZoom = zoomAnchorX + (docX - 24 - zoomAnchorX) * focusZoom;
  const panGuardX = safeLeftAfterZoom < 105 ? 105 - safeLeftAfterZoom : 0;
  ctx.translate(zoomAnchorX + panGuardX, zoomAnchorY);
  ctx.scale(focusZoom, focusZoom);
  ctx.translate(-zoomAnchorX, -zoomAnchorY);

  ctx.save();
  ctx.globalAlpha = pageIn.alpha;
  ctx.translate(docX + docW / 2, docY + docH / 2 + pageIn.y);
  ctx.rotate((-1.5 * Math.PI) / 180);
  ctx.translate(-(docX + docW / 2), -(docY + docH / 2));

  applyCardShadow(th);
  drawRoundedRect(docX, docY, docW, docH, 14);
  const docPaperGrad = ctx.createLinearGradient(docX, docY, docX, docY + docH);
  docPaperGrad.addColorStop(0, '#F7F4EC');
  docPaperGrad.addColorStop(1, '#EFEAE0');
  ctx.fillStyle = docPaperGrad;
  ctx.fill();
  clearShadow();

  ctx.strokeStyle = 'rgba(20, 20, 20, 0.08)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#181A1F';
  ctx.fillRect(docX + 48, docY + 42, docW - 96, 5);
  ctx.fillStyle = '#D93829';
  ctx.font = fontSpec('mono', 18, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(docType, docX + 48, docY + 60);

  const titleFs = fitFontSize(title, docW - 140, 34, 22, 800, 'display');
  ctx.fillStyle = '#141518';
  ctx.font = fontSpec('display', titleFs, 800);
  ctx.fillText(title, docX + 48, docY + 88);

  ctx.strokeStyle = 'rgba(20, 21, 24, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(docX + 48, docY + headerH + 6);
  ctx.lineTo(docX + docW - 48, docY + headerH + 6);
  ctx.stroke();

  ctx.fillStyle = 'rgba(20, 21, 24, 0.09)';
  drawRoundedRect(docX + 52, docY + headerH + 26, docW * 0.72, 13, 6);
  ctx.fill();
  drawRoundedRect(docX + 52, docY + headerH + 48, docW * 0.54, 13, 6);
  ctx.fill();

  const lineBoxes = [];
  lines.forEach((ln, li) => {
    const ly = lineStartY + li * lineSpacing;
    const textX = docX + 94;
    const maxLineW = docW - 148;
    const lFs = fitFontSize(ln, maxLineW, 34, 24, 600, 'mono');
    // V3.9 Progressive Line Focus: lines reveal sequentially synced to speech (active=1.0, past=0.42, upcoming=0.14)
    const pf = computeProgressiveLineAlpha(li, lines.length, tSec, durSec, props._sceneWords);

    ctx.save();
    ctx.globalAlpha = pageIn.alpha * pf.alpha;

    if (pf.isActive) {
      ctx.fillStyle = 'rgba(229, 169, 60, 0.14)';
      drawRoundedRect(docX + 46, ly - lFs * 0.78, docW - 92, lFs * 1.56, 8);
      ctx.fill();
    }

    ctx.fillStyle = pf.isActive ? '#D93829' : 'rgba(20, 21, 24, 0.38)';
    ctx.font = fontSpec('mono', 19, 700);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(li + 1).padStart(2, '0'), docX + 78, ly);

    ctx.font = fontSpec('mono', lFs, 600);
    const lw = Math.min(maxLineW, ctx.measureText(ln).width);
    lineBoxes.push({ x: textX, y: ly, w: lw, h: lFs * 1.38, fs: lFs });

    rawMarks.forEach((m, mi) => {
      if ((Number(m?.lineIndex) || 0) !== li) return;
      if (String(m?.type || 'highlight').toLowerCase() !== 'highlight') return;
      const mp = drawStroke(tSec, markBeats[mi], 0.42);
      if (mp <= 0.01) return;
      drawHighlighterStroke(textX - 10, ly - lFs * 0.7, lw + 20, lFs * 1.4, mp, 'rgba(245, 158, 11, 0.26)', {
        isLight: true,
        mode: 'paper_brush',
      });
    });

    ctx.fillStyle = '#181A1F';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(ln, textX, ly);
    ctx.restore();
  });

  const bottomFillerY = lineStartY + lines.length * lineSpacing + 18;
  if (bottomFillerY < docY + docH - 60) {
    ctx.fillStyle = 'rgba(20, 21, 24, 0.08)';
    drawRoundedRect(docX + 52, bottomFillerY, docW * 0.66, 13, 6);
    ctx.fill();
    drawRoundedRect(docX + 52, bottomFillerY + 24, docW * 0.44, 13, 6);
    ctx.fill();
  }

  rawMarks.forEach((m, mi) => {
    const li = Math.max(0, Math.min(lineBoxes.length - 1, Number(m?.lineIndex) || 0));
    const box = lineBoxes[li];
    if (!box) return;
    const mType = String(m?.type || 'highlight').toLowerCase();
    const mp = drawStroke(tSec, markBeats[mi], 0.40);
    if (mp <= 0.01) return;

    if (mType === 'redact') {
      ctx.fillStyle = '#121316';
      ctx.fillRect(box.x - 6, box.y - box.h * 0.52, (box.w + 12) * mp, box.h * 1.04);
    } else if (mType === 'circle' && rc) {
      const ell = rc.generator.ellipse(box.x + box.w / 2, box.y, box.w + 38, box.h + 20, {
        stroke: '#D93829',
        strokeWidth: 4,
        roughness: 1.5,
        seed: boilSeed(_activeSceneSeed + 311 + mi * 19, tSec, 8),
      });
      drawOnDrawable(ctx, rc, ell, mp, { stroke: '#D93829', strokeWidth: 4 });
    } else if (mType === 'strike' && rc) {
      const st = rc.generator.line(box.x - 8, box.y + 1, box.x + box.w + 8, box.y - 1, {
        stroke: '#D93829',
        strokeWidth: 4.5,
        roughness: 1.35,
        seed: boilSeed(_activeSceneSeed + 347 + mi * 19, tSec, 8),
      });
      drawOnDrawable(ctx, rc, st, mp, { stroke: '#D93829', strokeWidth: 4.5 });
    }
  });

  if (stamp) {
    const stampT = Math.min(durSec * 0.78, (markBeats[markBeats.length - 1] || 1.2) + 0.35);
    drawRoughStamp(
      stamp,
      docX + docW - 210,
      docY + docH - 96,
      (-6 * Math.PI) / 180,
      '#D93829',
      tSec,
      stampT,
      _activeSceneSeed + 501
    );
  }

  ctx.restore();

  const noteX = 1265;
  const noteW = 395;
  rawMarks.forEach((m, mi) => {
    const noteText = cleanDisplayText(clipTextAtWord(m?.note || '', 44));
    if (!noteText) return;
    const li = Math.max(0, Math.min(lines.length - 1, Number(m?.lineIndex) || 0));
    const targetY = lineStartY + li * lineSpacing;
    const noteY = Math.max(175, Math.min(835, targetY - 40 + mi * 18));
    const nIn = enterBlock(tSec, markBeats[mi] + 0.14, 0.34, 18);
    if (nIn.alpha <= 0.01) return;

    const mType = String(m?.type || 'highlight').toLowerCase();
    const accentCol = mType === 'circle' || mType === 'strike' ? '#D93829' : '#E5A93C';

    ctx.save();
    ctx.globalAlpha = nIn.alpha;

    const arrowP = drawStroke(tSec, markBeats[mi] + 0.08, 0.32);
    if (rc && arrowP > 0.01) {
      const fromX = docX + docW - 24;
      const toX = noteX - 10;
      const midX = (fromX + toX) / 2;
      const arr = rc.generator.curve(
        [
          [fromX, targetY],
          [midX, (targetY + noteY + 38) / 2 - 14],
          [toX, noteY + 38],
        ],
        {
          stroke: accentCol,
          strokeWidth: 3.2,
          roughness: 1.2,
          seed: boilSeed(_activeSceneSeed + 601 + mi * 17, tSec, 8),
        }
      );
      drawOnDrawable(ctx, rc, arr, arrowP, { stroke: accentCol, strokeWidth: 3.2 });
    }

    applyCardShadow(th);
    drawRoundedRect(noteX, noteY + nIn.y, noteW, 86, 14);
    ctx.fillStyle = th.isLight ? '#181A1F' : '#1D2027';
    ctx.fill();
    clearShadow();
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = fontSpec('body', 23, 700);
    const nLines = wrapTextLines(noteText, noteW - 36).slice(0, 2);
    ctx.fillStyle = '#F2EFE9';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const startNy = noteY + nIn.y + 43 - ((nLines.length - 1) * 28) / 2;
    nLines.forEach((nl, nli) => {
      ctx.fillText(nl, noteX + 18, startNy + nli * 28);
    });
    ctx.restore();
  });

  ctx.restore();
}

function drawChatThread(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);

  const header = cleanDisplayText(props.header || 'AI ASSISTANT').toUpperCase();
  const rawMessages =
    Array.isArray(props.messages) && props.messages.length >= 2
      ? props.messages.slice(0, 4)
      : [
          { role: 'user', text: 'Give me the exact breakdown for this claim.' },
          { role: 'ai', text: 'Here is a confident answer with zero verified sources.' },
        ];
  const flag = props.flag && typeof props.flag === 'object' ? props.flag : null;

  const frameIn = enterBlock(tSec, 0.02, 0.36, 20);
  const winX = flag ? 150 : 250;
  const winY = 112;
  const winW = flag ? 1180 : 1420;
  const winH = 856;
  const headerH = 74;

  ctx.save();
  ctx.globalAlpha = frameIn.alpha;

  applyCardShadow(th);
  drawRoundedRect(winX, winY + frameIn.y * 0.5, winW, winH, 22);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  const wy = winY + frameIn.y * 0.5;
  ctx.save();
  drawRoundedRect(winX, wy, winW, headerH, 22);
  ctx.fillStyle = th.isLight ? 'rgba(20,21,24,0.06)' : 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(winX, wy + headerH);
  ctx.lineTo(winX + winW, wy + headerH);
  ctx.stroke();

  drawIcon(ctx, 'bot', winX + 28, wy + 22, 30, th.accent, 2.2);
  ctx.fillStyle = th.text;
  ctx.font = fontSpec('mono', 22, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(header, winX + 72, wy + headerH / 2 + 1);

  ctx.fillStyle = '#2EAD6B';
  ctx.beginPath();
  ctx.arc(winX + winW - 38, wy + headerH / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const msgBeats = rawMessages.map((m, idx) =>
    resolveBeatTime(props, m?.at, 0.08 + idx * (0.56 / Math.max(2, rawMessages.length)), durSec)
  );

  const bodyTop = wy + headerH + 34;
  const bodyAvailH = winH - headerH - 64;
  const maxBubbleW = Math.round(winW * 0.72);
  const msgFont = rawMessages.length >= 4 ? 24 : 28;
  const msgLineH = Math.round(msgFont * 1.38);

  const laidOut = rawMessages.map((m, idx) => {
    const cleanTxt = cleanDisplayText(clipTextAtWord(m?.text || '', 130));
    ctx.font = fontSpec('body', msgFont, 600);
    const wrapped = wrapTextLines(cleanTxt, maxBubbleW - 56).slice(0, 3);
    const maxW = wrapped.reduce((acc, l) => Math.max(acc, ctx.measureText(l).width), 160);
    const bw = Math.min(maxBubbleW, Math.max(260, maxW + 58));
    const bh = Math.max(76, wrapped.length * msgLineH + 38);
    return {
      role: String(m?.role || 'ai').toLowerCase() === 'user' ? 'user' : 'ai',
      text: cleanTxt,
      wrapped,
      bw,
      bh,
      idx,
    };
  });

  const totalStackH = laidOut.reduce((acc, b) => acc + b.bh, 0) + Math.max(0, laidOut.length - 1) * 24;
  const gapY = totalStackH > bodyAvailH ? 14 : 24;
  let curY = bodyTop;
  let flaggedGeom = null;

  laidOut.forEach((b, idx) => {
    const beatT = msgBeats[idx];
    const mIn = enterBlock(tSec, beatT, 0.32, 20);
    const bx = b.role === 'user' ? winX + winW - 40 - b.bw : winX + 94;
    const by = curY + mIn.y;
    curY += b.bh + gapY;
    if (mIn.alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = mIn.alpha;

    if (b.role === 'ai') {
      drawRoundedRect(winX + 30, by + 10, 48, 48, 14);
      ctx.fillStyle = th.badgeFill;
      ctx.fill();
      ctx.strokeStyle = th.badgeStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      drawIcon(ctx, 'bot', winX + 41, by + 21, 26, th.accent, 2.2);
    }

    drawRoundedRect(bx, by, b.bw, b.bh, 18);
    if (b.role === 'user') {
      ctx.fillStyle = th.isLight ? '#181A1F' : 'rgba(229, 169, 60, 0.16)';
      ctx.fill();
      ctx.strokeStyle = th.isLight ? '#181A1F' : 'rgba(229, 169, 60, 0.45)';
    } else {
      ctx.fillStyle = th.isLight ? 'rgba(20, 21, 24, 0.06)' : 'rgba(242, 239, 233, 0.07)';
      ctx.fill();
      ctx.strokeStyle = th.cardBorder;
    }
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const dt = tSec - beatT;
    const isTypingDots = b.role === 'ai' && dt < 0.22;
    if (isTypingDots) {
      for (let d = 0; d < 3; d++) {
        const pulse = 0.35 + 0.65 * Math.abs(Math.sin(dt * 14 + d * 1.1));
        ctx.fillStyle = th.accent;
        ctx.globalAlpha = mIn.alpha * pulse;
        ctx.beginPath();
        ctx.arc(bx + 36 + d * 18, by + b.bh / 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const revealRatio = b.role === 'ai' ? clamp01((dt - 0.18) / 0.44) : 1.0;
      const totalChars = b.text.length;
      let budget = Math.max(1, Math.ceil(totalChars * revealRatio));

      ctx.font = fontSpec('body', msgFont, 600);
      ctx.fillStyle = b.role === 'user' && th.isLight ? '#F2EFE9' : th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const textStartY = by + b.bh / 2 - ((b.wrapped.length - 1) * msgLineH) / 2;
      b.wrapped.forEach((ln, li) => {
        if (budget <= 0) return;
        const ly = textStartY + li * msgLineH;
        const shown = budget >= ln.length ? ln : ln.slice(0, budget);
        budget -= ln.length + 1;
        ctx.fillText(shown, bx + 28, ly);

        if (flag && Number(flag.messageIndex) === idx && !flaggedGeom) {
          const phrase = cleanDisplayText(flag.phrase || '').toLowerCase();
          const pos = phrase ? ln.toLowerCase().indexOf(phrase) : -1;
          if (pos >= 0) {
            const preW = ctx.measureText(ln.slice(0, pos)).width;
            const phW = ctx.measureText(ln.slice(pos, pos + phrase.length)).width;
            flaggedGeom = {
              cx: bx + 28 + preW + phW / 2,
              cy: ly,
              w: phW + 34,
              h: msgFont * 1.55,
              msgBeat: beatT,
            };
          }
        }
      });

      if (flag && Number(flag.messageIndex) === idx && !flaggedGeom) {
        flaggedGeom = {
          cx: bx + b.bw / 2,
          cy: by + b.bh / 2,
          w: Math.min(b.bw - 24, 340),
          h: msgFont * 1.65,
          msgBeat: beatT,
        };
      }
    }

    ctx.restore();
  });

  if (flag && flaggedGeom) {
    const tone = String(flag.tone || 'error').toLowerCase();
    const flagColor = tone === 'insight' ? '#2EAD6B' : tone === 'funny' ? '#E5A93C' : '#D93829';
    const flagBeat = Math.min(
      durSec * 0.78,
      Math.max(flaggedGeom.msgBeat + 0.50, resolveBeatTime(props, flag.phrase, 0.62, durSec))
    );
    const flagP = drawStroke(tSec, flagBeat, 0.40);
    if (flagP > 0.01) {
      if (rc) {
        const ell = rc.generator.ellipse(flaggedGeom.cx, flaggedGeom.cy, flaggedGeom.w, flaggedGeom.h, {
          stroke: flagColor,
          strokeWidth: 4.2,
          roughness: 1.5,
          seed: boilSeed(_activeSceneSeed + 709, tSec, 8),
        });
        drawOnDrawable(ctx, rc, ell, flagP, { stroke: flagColor, strokeWidth: 4.2 });
      }

      const noteText = cleanDisplayText(clipTextAtWord(flag.note || 'Caught it.', 48));
      const cardX = winX + winW + 42;
      const cardW = WIDTH - cardX - 96;
      const cardY = Math.max(190, Math.min(770, flaggedGeom.cy - 54));
      const cardIn = enterBlock(tSec, flagBeat + 0.14, 0.34, 18);

      if (rc) {
        const arr = rc.generator.curve(
          [
            [flaggedGeom.cx + flaggedGeom.w / 2, flaggedGeom.cy],
            [(flaggedGeom.cx + flaggedGeom.w / 2 + cardX) / 2, cardY + 18],
            [cardX - 8, cardY + 52],
          ],
          {
            stroke: flagColor,
            strokeWidth: 3.4,
            roughness: 1.25,
            seed: boilSeed(_activeSceneSeed + 733, tSec, 8),
          }
        );
        drawOnDrawable(ctx, rc, arr, drawStroke(tSec, flagBeat + 0.10, 0.32), {
          stroke: flagColor,
          strokeWidth: 3.4,
        });
      }

      if (cardIn.alpha > 0.01 && cardW >= 220) {
        ctx.save();
        ctx.globalAlpha = cardIn.alpha;
        applyCardShadow(th);
        drawRoundedRect(cardX, cardY + cardIn.y, cardW, 118, 16);
        ctx.fillStyle = th.isLight ? '#181A1F' : '#1D2027';
        ctx.fill();
        clearShadow();
        ctx.strokeStyle = flagColor;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        const flagLabel = tone === 'insight' ? 'INSIGHT' : tone === 'funny' ? 'WAIT...' : 'FLAGGED';
        ctx.fillStyle = flagColor;
        ctx.font = fontSpec('mono', 16, 800);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(flagLabel, cardX + 20, cardY + cardIn.y + 18);

        ctx.font = fontSpec('body', 24, 700);
        ctx.fillStyle = '#F2EFE9';
        const nLines = wrapTextLines(noteText, cardW - 40).slice(0, 2);
        nLines.forEach((nl, ni) => {
          ctx.fillText(nl, cardX + 20, cardY + cardIn.y + 46 + ni * 30);
        });
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

function drawCausalChain(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);

  const kicker = cleanDisplayText(props.kicker || '');
  const title = cleanDisplayText(clipTextAtWord(props.title || '', 54));
  const rawEvents =
    Array.isArray(props.events) && props.events.length >= 3
      ? props.events.slice(0, 5)
      : [
          { label: 'Trigger Event', kind: 'cause', icon: 'zap' },
          { label: 'Chain Reaction', kind: 'step', icon: 'layers' },
          { label: 'Unexpected Twist', kind: 'twist', icon: 'alert' },
          { label: 'Final Outcome', kind: 'effect', icon: 'target' },
        ];

  const n = rawEvents.length;
  const beats = rawEvents.map((ev, idx) =>
    resolveBeatTime(props, ev?.at, 0.08 + idx * (0.64 / Math.max(3, n)), durSec)
  );

  let shakeDx = 0;
  let shakeDy = 0;
  for (let i = 1; i < n; i++) {
    const s = computeMicroShake(tSec, beats[i], 0.16, 2.0);
    shakeDx += s.dx;
    shakeDy += s.dy;
  }

  const headIn = enterBlock(tSec, 0.02, 0.36, 18);

  ctx.save();
  ctx.translate(shakeDx, shakeDy);

  if (kicker) {
    drawEditorialKicker(kicker, th, headIn.alpha, 96, 'zap');
  }
  if (title) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    const tFs = fitFontSize(title, 1460, 48, 30, 800, 'display');
    ctx.font = fontSpec('display', tFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, WIDTH / 2, (kicker ? 174 : 138) + headIn.y * 0.4);
    ctx.restore();
  }

  const sidePad = 128;
  const availW = WIDTH - sidePad * 2;
  const arrowGap = n >= 5 ? 64 : n === 4 ? 82 : 108;
  const plaqueW = Math.min(295, Math.floor((availW - arrowGap * (n - 1)) / n));
  const plaqueH = 408;
  const totalRowW = n * plaqueW + (n - 1) * arrowGap;
  const startX = (WIDTH - totalRowW) / 2;
  const baseY = title || kicker ? 355 : 315;

  const isTrChain = isTurkishProps(props);
  const KIND_META = {
    cause: { color: th.accent, tag: isTrChain ? 'NEDEN' : 'CAUSE', defaultIcon: 'zap' },
    step: { color: th.isLight ? '#4A5160' : '#8E96A8', tag: isTrChain ? 'ADIM' : 'STEP', defaultIcon: 'layers' },
    twist: { color: '#D93829', tag: isTrChain ? 'KIRILMA' : 'TWIST', defaultIcon: 'alert' },
    effect: { color: '#E5A93C', tag: isTrChain ? 'SONUÇ' : 'EFFECT', defaultIcon: 'target' },
  };

  rawEvents.forEach((ev, idx) => {
    const beatT = beats[idx];
    const kindKey = KIND_META[String(ev?.kind || '').toLowerCase()]
      ? String(ev.kind).toLowerCase()
      : idx === 0
        ? 'cause'
        : idx === n - 1
          ? 'effect'
          : 'step';
    const km = KIND_META[kindKey];
    const isEffect = kindKey === 'effect' || idx === n - 1;
    const isTwist = kindKey === 'twist';

    const px = startX + idx * (plaqueW + arrowGap);
    const py = baseY;
    const pIn = enterBlock(tSec, beatT, 0.32, 30);
    if (pIn.alpha <= 0.01) return;

    let rotRad = 0;
    if (idx < n - 1) {
      const nextBeat = beats[idx + 1];
      const tipStart = Math.max(beatT + 0.14, nextBeat - 0.22);
      const dtTip = tSec - tipStart;
      if (dtTip > 0) {
        const hitP = clamp01(dtTip / 0.22);
        const settleP = clamp01((dtTip - 0.22) / 0.32);
        const angleDeg =
          hitP < 1
            ? lerp(0, 14, resolveEase('power2.in')(hitP))
            : lerp(14, 2.5, resolveEase('power3.out')(settleP));
        rotRad = (angleDeg * Math.PI) / 180;
      }
    }

    const effectScale = isEffect ? popEmphasis(tSec, beatT + 0.06, 0.44, 1.5).scale * 1.06 : 1.0;
    const cardScale = isEffect ? Math.max(0.95, effectScale) : 1.0;

    ctx.save();
    ctx.globalAlpha = pIn.alpha;
    const pivotX = px + plaqueW * 0.78;
    const pivotY = py + plaqueH;
    ctx.translate(pivotX, pivotY + pIn.y);
    ctx.rotate(rotRad);
    ctx.scale(cardScale, cardScale);
    ctx.translate(-pivotX, -pivotY);

    applyCardShadow(th);
    drawRoundedRect(px, py, plaqueW, plaqueH, 18);
    ctx.fillStyle = th.cardFill;
    ctx.fill();
    clearShadow();

    if (rc) {
      const borderD = rc.generator.rectangle(px + 2, py + 2, plaqueW - 4, plaqueH - 4, {
        stroke: isEffect || isTwist ? km.color : th.cardBorder,
        strokeWidth: isEffect || isTwist ? 3.6 : 2,
        roughness: 1.05,
        seed: _activeSceneSeed + 811 + idx * 11,
      });
      rc.draw(borderD);
    }

    ctx.fillStyle = th.muted;
    ctx.font = fontSpec('mono', 18, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(idx + 1).padStart(2, '0'), px + 20, py + 22);

    ctx.font = fontSpec('mono', 14, 800);
    const tagW = ctx.measureText(km.tag).width + 22;
    drawRoundedRect(px + plaqueW - 18 - tagW, py + 18, tagW, 26, 999);
    ctx.fillStyle = isTwist
      ? 'rgba(217, 56, 41, 0.16)'
      : isEffect
        ? 'rgba(229, 169, 60, 0.18)'
        : 'rgba(154,157,166,0.14)';
    ctx.fill();
    ctx.fillStyle = km.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(km.tag, px + plaqueW - 18 - tagW / 2, py + 31);

    const iconName = sanitizeIconName(ev?.icon || km.defaultIcon, km.defaultIcon);
    const medSize = 74;
    const medX = px + plaqueW / 2 - medSize / 2;
    const medY = py + 92;
    drawRoundedRect(medX, medY, medSize, medSize, 20);
    ctx.fillStyle = isTwist ? 'rgba(217, 56, 41, 0.15)' : 'rgba(229, 169, 60, 0.12)';
    ctx.fill();
    ctx.strokeStyle = km.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawIcon(ctx, iconName, medX + 17, medY + 17, 40, km.color, 2.2);

    if (isTwist && rc) {
      const boltP = drawStroke(tSec, beatT + 0.14, 0.30);
      if (boltP > 0.01) {
        const bx = px + plaqueW - 22;
        const by = py + 76;
        const bolt = rc.generator.linearPath(
          [
            [bx - 8, by - 16],
            [bx - 22, by + 6],
            [bx - 6, by + 8],
            [bx - 18, by + 30],
          ],
          {
            stroke: '#E5A93C',
            strokeWidth: 3.4,
            roughness: 1.1,
            seed: boilSeed(_activeSceneSeed + 877 + idx, tSec, 8),
          }
        );
        drawOnDrawable(ctx, rc, bolt, boltP, { stroke: '#E5A93C', strokeWidth: 3.4 });
      }
    }

    const cleanLabel = cleanDisplayText(clipTextAtWord(ev?.label || `Step ${idx + 1}`, 34));
    const lblFs = n >= 5 ? 24 : 28;
    ctx.font = fontSpec('body', lblFs, 800);
    const lblLines = wrapTextLines(cleanLabel, plaqueW - 34).slice(0, 3);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lblLineH = Math.round(lblFs * 1.28);
    const lblStartY = py + 244 - ((lblLines.length - 1) * lblLineH) / 2;
    lblLines.forEach((ln, li) => {
      ctx.fillText(ln, px + plaqueW / 2, lblStartY + li * lblLineH);
    });

    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 26, py + plaqueH - 42);
    ctx.lineTo(px + plaqueW - 26, py + plaqueH - 42);
    ctx.stroke();

    ctx.restore();

    if (idx < n - 1) {
      const nextBeat = beats[idx + 1];
      const arrP = drawStroke(tSec, Math.max(beatT + 0.14, nextBeat - 0.24), 0.26);
      const ax1 = px + plaqueW + 10;
      const ax2 = px + plaqueW + arrowGap - 10;
      const ay = py + plaqueH * 0.48;
      if (rc && arrP > 0.01) {
        const lineD = rc.generator.line(ax1, ay, ax2 - 8, ay, {
          stroke: th.accent,
          strokeWidth: 3.4,
          roughness: 1.15,
          seed: _activeSceneSeed + 911 + idx,
        });
        drawOnDrawable(ctx, rc, lineD, arrP, { stroke: th.accent, strokeWidth: 3.4 });
        if (arrP > 0.72) {
          const headD = rc.generator.linearPath(
            [
              [ax2 - 18, ay - 11],
              [ax2 - 4, ay],
              [ax2 - 18, ay + 11],
            ],
            { stroke: th.accent, strokeWidth: 3.4, roughness: 0.9, seed: _activeSceneSeed + 931 + idx }
          );
          drawOnDrawable(ctx, rc, headD, (arrP - 0.72) / 0.28, { stroke: th.accent, strokeWidth: 3.4 });
        }
      }

      const sparkDt = tSec - nextBeat;
      if (sparkDt >= 0 && sparkDt < 0.28) {
        const sp = clamp01(sparkDt / 0.28);
        const sAlpha = 1 - sp;
        const sx = px + plaqueW + arrowGap;
        const sy = py + plaqueH * 0.32;
        ctx.save();
        ctx.globalAlpha = sAlpha;
        ctx.strokeStyle = th.accent;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        const angles = [-2.35, -1.55, -0.75];
        angles.forEach((ang) => {
          const r1 = 10 + sp * 18;
          const r2 = 22 + sp * 34;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(ang) * r1, sy + Math.sin(ang) * r1);
          ctx.lineTo(sx + Math.cos(ang) * r2, sy + Math.sin(ang) * r2);
          ctx.stroke();
        });
        ctx.restore();
      }
    }
  });

  ctx.restore();
}

function drawForkPath(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);

  const question = cleanDisplayText(clipTextAtWord(props.question || 'Which path actually works?', 56));
  const rawBranches =
    Array.isArray(props.branches) && props.branches.length >= 2
      ? props.branches.slice(0, 4)
      : [
          { label: 'Old Manual Way', fate: 'dead_end', note: 'Too slow', icon: 'clock' },
          { label: 'Automated Pipeline', fate: 'chosen', note: 'Scales cleanly', icon: 'rocket' },
        ];

  const n = rawBranches.length;
  const trunkIn = enterBlock(tSec, 0.02, 0.36, 22);

  const qX = 120;
  const qW = 450;
  const qH = 260;
  const qY = HEIGHT / 2 - qH / 2;
  const forkX = qX + qW + 78;
  const forkY = HEIGHT / 2;

  ctx.save();

  ctx.save();
  ctx.globalAlpha = trunkIn.alpha;
  applyCardShadow(th);
  drawRoundedRect(qX, qY + trunkIn.y * 0.5, qW, qH, 22);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  clearShadow();
  if (rc) {
    const qBox = rc.generator.rectangle(qX + 2, qY + trunkIn.y * 0.5 + 2, qW - 4, qH - 4, {
      stroke: th.accent,
      strokeWidth: 2.8,
      roughness: 1.05,
      seed: _activeSceneSeed + 1001,
    });
    rc.draw(qBox);
  }
  const isStoryFork = isStoryToneProps(props);
  const forkIsTr = isTurkishProps(props);
  const forkTopLabel = isStoryFork
    ? (props.kicker ? smartUpper(localizeLabel(props.kicker, props)) : (forkIsTr ? 'YOL' : 'PATH'))
    : localizeLabel('DECISION POINT', props);
  drawIcon(ctx, 'compass', qX + 32, qY + trunkIn.y * 0.5 + 30, 34, th.accent, 2.2);
  ctx.fillStyle = th.accent;
  ctx.font = fontSpec('mono', 16, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(forkTopLabel, qX + 78, qY + trunkIn.y * 0.5 + 48);

  const qFs = fitFontSize(question, qW - 60, 34, 24, 800, 'display');
  ctx.font = fontSpec('display', qFs, 800);
  const qLines = wrapTextLines(question, qW - 60).slice(0, 3);
  ctx.fillStyle = th.text;
  const qLineH = Math.round(qFs * 1.28);
  const qStartY = qY + trunkIn.y * 0.5 + 148 - ((qLines.length - 1) * qLineH) / 2;
  qLines.forEach((ln, li) => {
    ctx.fillText(ln, qX + 32, qStartY + li * qLineH);
  });
  ctx.restore();

  const stubP = drawStroke(tSec, 0.12, 0.28);
  if (rc && stubP > 0.01) {
    const stubD = rc.generator.line(qX + qW + 4, forkY, forkX, forkY, {
      stroke: th.accent,
      strokeWidth: 4.5,
      roughness: 1.0,
      seed: _activeSceneSeed + 1019,
    });
    drawOnDrawable(ctx, rc, stubD, stubP, { stroke: th.accent, strokeWidth: 4.5 });
  }
  ctx.fillStyle = th.accent;
  ctx.beginPath();
  ctx.arc(forkX, forkY, 9 * trunkIn.alpha, 0, Math.PI * 2);
  ctx.fill();

  const cardX = 955;
  const cardW = 825;
  const topBound = 132;
  const bottomBound = 948;
  const availH = bottomBound - topBound;
  const cardGap = n >= 4 ? 22 : 34;
  const cardH = Math.min(206, Math.floor((availH - cardGap * (n - 1)) / n));
  const totalCardsH = n * cardH + (n - 1) * cardGap;
  const firstCardY = (HEIGHT - totalCardsH) / 2;

  rawBranches.forEach((br, idx) => {
    const fate = ['chosen', 'dead_end', 'risky'].includes(String(br?.fate || '').toLowerCase())
      ? String(br.fate).toLowerCase()
      : idx === n - 1
        ? 'chosen'
        : 'dead_end';
    const isChosen = fate === 'chosen';
    const isDead = fate === 'dead_end';

    const bBeat = resolveBeatTime(props, br?.at, 0.16 + idx * (0.50 / Math.max(2, n)), durSec);
    const pathP = drawStroke(tSec, bBeat, 0.38);
    const cardIn = enterBlock(tSec, bBeat + 0.16, 0.34, 18);

    const cy = firstCardY + idx * (cardH + cardGap) + cardH / 2;
    const topY = firstCardY + idx * (cardH + cardGap);

    const deadXBeat = bBeat + 0.42;
    const deadXP = isDead ? drawStroke(tSec, deadXBeat, 0.28) : 0;
    const branchDim = isDead ? lerp(1.0, 0.30, clamp01((tSec - (deadXBeat + 0.14)) / 0.30)) : 1.0;

    const chosenBoost = isChosen ? clamp01((tSec - (bBeat + 0.32)) / 0.32) : 0;
    const strokeW = isChosen ? lerp(3.4, 6.5, chosenBoost) : 3.2;
    const branchColor = isChosen ? th.accent : isDead ? '#D93829' : '#E5A93C';

    if (rc && pathP > 0.01) {
      const midX1 = forkX + (cardX - forkX) * 0.42;
      const midX2 = forkX + (cardX - forkX) * 0.72;
      const curveD = rc.generator.curve(
        [
          [forkX, forkY],
          [midX1, lerp(forkY, cy, 0.35)],
          [midX2, lerp(forkY, cy, 0.88)],
          [cardX - 18, cy],
        ],
        {
          stroke: branchColor,
          strokeWidth: strokeW,
          roughness: 1.15,
          seed: _activeSceneSeed + 1101 + idx * 17,
        }
      );
      drawOnDrawable(ctx, rc, curveD, pathP, { stroke: branchColor, strokeWidth: strokeW, alpha: branchDim });
    }

    if (isDead && rc && deadXP > 0.01) {
      const xCx = cardX - 24;
      const r = 18;
      const s1 = rc.generator.line(xCx - r, cy - r, xCx + r, cy + r, {
        stroke: '#D93829',
        strokeWidth: 4.5,
        roughness: 1.2,
        seed: boilSeed(_activeSceneSeed + 1201 + idx * 13, tSec, 8),
      });
      const s2 = rc.generator.line(xCx + r, cy - r, xCx - r, cy + r, {
        stroke: '#D93829',
        strokeWidth: 4.5,
        roughness: 1.2,
        seed: boilSeed(_activeSceneSeed + 1231 + idx * 13, tSec, 8),
      });
      drawOnDrawable(ctx, rc, s1, clamp01(deadXP * 2), { stroke: '#D93829', strokeWidth: 4.5 });
      drawOnDrawable(ctx, rc, s2, clamp01((deadXP - 0.5) * 2), { stroke: '#D93829', strokeWidth: 4.5 });
    }

    if (cardIn.alpha <= 0.01) return;

    const cScale = isChosen ? lerp(1.0, 1.045, popEmphasis(tSec, bBeat + 0.32, 0.42, 1.4).p) : 1.0;

    ctx.save();
    ctx.globalAlpha = cardIn.alpha * branchDim;
    ctx.translate(cardX + cardW / 2, topY + cardH / 2 + cardIn.y * 0.5);
    ctx.scale(cScale, cScale);
    ctx.translate(-(cardX + cardW / 2), -(topY + cardH / 2));

    applyCardShadow(th);
    drawRoundedRect(cardX, topY, cardW, cardH, 18);
    ctx.fillStyle = th.cardFill;
    ctx.fill();
    clearShadow();
    ctx.strokeStyle = isChosen ? th.accent : th.cardBorder;
    ctx.lineWidth = isChosen ? 2.6 : 1.5;
    ctx.stroke();

    if (isChosen && rc && chosenBoost > 0.02) {
      const hlFrame = rc.generator.rectangle(cardX + 4, topY + 4, cardW - 8, cardH - 8, {
        stroke: th.accent,
        strokeWidth: 3.2,
        roughness: 1.15,
        seed: _activeSceneSeed + 1301 + idx,
      });
      drawOnDrawable(ctx, rc, hlFrame, chosenBoost, { stroke: th.accent, strokeWidth: 3.2 });
    }

    const defaultIc = isChosen ? 'rocket' : isDead ? 'x' : 'alert';
    const icName = sanitizeIconName(br?.icon || defaultIc, defaultIc);
    const icSize = Math.min(62, cardH - 42);
    const icX = cardX + 26;
    const icY = topY + (cardH - icSize) / 2;
    drawRoundedRect(icX, icY, icSize, icSize, 16);
    ctx.fillStyle = isChosen
      ? 'rgba(229, 169, 60, 0.16)'
      : isDead
        ? 'rgba(217, 56, 41, 0.12)'
        : 'rgba(229, 169, 60, 0.12)';
    ctx.fill();
    drawIcon(ctx, icName, icX + icSize * 0.22, icY + icSize * 0.22, icSize * 0.56, branchColor, 2.4);

    const textX = icX + icSize + 26;
    const lblText = cleanDisplayText(clipTextAtWord(br?.label || `Option ${idx + 1}`, 44));
    const noteText = cleanDisplayText(clipTextAtWord(br?.note || '', 50));
    const isTr = isTurkishProps(props);
    const customBrBadge = br?.badge ? smartUpper(cleanDisplayText(br.badge)) : '';
    const badgeTxt = isStoryFork
      ? (customBrBadge || (isChosen ? (isTr ? 'SEÇİM' : 'CHOICE') : ''))
      : (customBrBadge || (isChosen ? (isTr ? 'SEÇİLEN' : 'CHOSEN') : isDead ? (isTr ? 'ÇIKMAZ' : 'DEAD END') : (isTr ? 'RİSKLİ' : 'RISKY')));

    let bw = 0;
    if (badgeTxt) {
      ctx.font = fontSpec('mono', 15, 800);
      bw = ctx.measureText(badgeTxt).width + 26;
      drawRoundedRect(cardX + cardW - 24 - bw, topY + 20, bw, 28, 999);
      ctx.fillStyle = isChosen
        ? 'rgba(229, 169, 60, 0.20)'
        : isDead
          ? 'rgba(217, 56, 41, 0.16)'
          : 'rgba(229, 169, 60, 0.14)';
      ctx.fill();
      ctx.fillStyle = branchColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeTxt, cardX + cardW - 24 - bw / 2, topY + 35);
    }

    const lblMaxW = cardW - (textX - cardX) - bw - 48;
    const lblFs = fitFontSize(lblText, lblMaxW, cardH >= 150 ? 34 : 28, 22, 800, 'body');
    ctx.font = fontSpec('body', lblFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(lblText, textX, noteText ? topY + cardH * 0.38 : topY + cardH * 0.5);

    if (noteText) {
      const nFs = fitFontSize(noteText, cardW - (textX - cardX) - 36, 23, 17, 600, 'body');
      ctx.font = fontSpec('body', nFs, 600);
      ctx.fillStyle = isChosen ? th.accent : th.muted;
      ctx.fillText(noteText, textX, topY + cardH * 0.72);
    }

    ctx.restore();
  });

  ctx.restore();
}

// ============================================================================
// PHASE 4B: 5 SYSTEM & DEPTH DOCUMENTARY TEMPLATES + PROGRESS STRIP
// (evidence_board, system_map, layer_peel, loop_cycle, before_after_wipe)
// ============================================================================

function drawProgressStrip(props, tSec, isTransparent, isChroma) {
  if (isTransparent || isChroma || props?.showProgressStrip !== true) return;
  const totalDur = Number(props._totalDurationSec);
  if (!Number.isFinite(totalDur) || totalDur <= 0.1) return;
  const globalSec = Math.max(0, (Number(props._sceneStartSec) || 0) + tSec);
  const ratio = clamp01(globalSec / totalDur);
  const th = getThemePalette(props);
  const padX = 28;
  const barW = WIDTH - padX * 2;
  const barH = 4;
  const barY = HEIGHT - 10;

  ctx.save();
  drawRoundedRect(padX, barY, barW, barH, 2);
  ctx.fillStyle = th.isLight ? 'rgba(20, 21, 24, 0.14)' : 'rgba(242, 239, 233, 0.14)';
  ctx.fill();

  const fillW = Math.max(6, barW * ratio);
  drawRoundedRect(padX, barY, fillW, barH, 2);
  ctx.fillStyle = th.accent;
  ctx.fill();

  if (rc && fillW > 18) {
    const stripLine = rc.generator.line(padX, barY + barH / 2, padX + fillW, barY + barH / 2, {
      stroke: th.accent,
      strokeWidth: 2.2,
      roughness: 0.65,
      seed: 777,
    });
    rc.draw(stripLine);
  }

  ctx.fillStyle = th.accent;
  ctx.beginPath();
  ctx.arc(padX + fillW, barY + barH / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEvidenceBoard(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const kicker = cleanDisplayText(props.kicker || '');
  const title = cleanDisplayText(clipTextAtWord(props.title || '', 54));
  const rawNodes =
    Array.isArray(props.nodes) && props.nodes.length >= 3
      ? props.nodes.slice(0, 6)
      : [
          { id: 'n1', label: 'Primary Clue', note: 'Timestamped log', icon: 'file_text', unknown: false },
          { id: 'n2', label: 'Hidden Link', note: 'Shared account', icon: 'search', unknown: false },
          { id: 'n3', label: 'Missing Piece', note: 'Unverified source', icon: 'alert', unknown: true },
        ];
  const nodes = rawNodes.map((nd, idx) => ({
    id: String(nd?.id || `n${idx + 1}`).trim(),
    label: cleanDisplayText(clipTextAtWord(nd?.label || `Clue ${idx + 1}`, 34)),
    note: cleanDisplayText(clipTextAtWord(nd?.note || '', 40)),
    icon: sanitizeIconName(nd?.icon || (nd?.unknown ? 'search' : 'file_text'), 'file_text'),
    unknown: Boolean(nd?.unknown),
    at: nd?.at || '',
  }));
  const nodeMap = new Map();

  const rawLinks = Array.isArray(props.links) && props.links.length > 0 ? props.links.slice(0, 6) : [];
  const validLinks = [];
  for (let i = 0; i < rawLinks.length; i++) {
    const lk = rawLinks[i];
    const fromId = String(lk?.from || '').trim();
    const toId = String(lk?.to || '').trim();
    const hasFrom = nodes.some((n) => n.id === fromId);
    const hasTo = nodes.some((n) => n.id === toId);
    if (hasFrom && hasTo && fromId !== toId) {
      validLinks.push({
        from: fromId,
        to: toId,
        label: cleanDisplayText(clipTextAtWord(lk?.label || '', 24)),
        at: lk?.at || '',
      });
    }
  }
  if (validLinks.length === 0) {
    for (let i = 0; i < nodes.length - 1; i++) {
      validLinks.push({ from: nodes[i].id, to: nodes[i + 1].id, label: '', at: '' });
    }
  }

  const headIn = enterBlock(tSec, 0.02, 0.36, 18);

  ctx.save();
  if (isTransparent) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha * 0.92;
    drawRoundedRect(92, 66, WIDTH - 184, HEIGHT - 132, 26);
    ctx.fillStyle = th.isLight ? 'rgba(246, 243, 237, 0.94)' : 'rgba(18, 19, 22, 0.92)';
    ctx.fill();
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (kicker) {
    drawEditorialKicker(kicker, th, headIn.alpha, 96, 'search');
  }
  if (title) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    const tFs = fitFontSize(title, 1480, 44, 28, 800, 'display');
    ctx.font = fontSpec('display', tFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, WIDTH / 2, (kicker ? 166 : 128) + headIn.y * 0.4);
    ctx.restore();
  }

  // Deterministic non-overlapping corkboard slots for 3-6 cards
  const n = nodes.length;
  const topOffset = title || kicker ? 225 : 165;
  const boardH = 940 - topOffset;
  const cardW = n <= 3 ? 440 : n === 4 ? 450 : 395;
  const cardH = n <= 4 ? 210 : 196;

  const SLOTS = {
    3: [
      [440, topOffset + boardH * 0.25],
      [1480, topOffset + boardH * 0.25],
      [960, topOffset + boardH * 0.77],
    ],
    4: [
      [485, topOffset + boardH * 0.24],
      [1435, topOffset + boardH * 0.28],
      [515, topOffset + boardH * 0.78],
      [1405, topOffset + boardH * 0.75],
    ],
    5: [
      [395, topOffset + boardH * 0.24],
      [960, topOffset + boardH * 0.21],
      [1525, topOffset + boardH * 0.26],
      [630, topOffset + boardH * 0.77],
      [1290, topOffset + boardH * 0.77],
    ],
    6: [
      [395, topOffset + boardH * 0.24],
      [960, topOffset + boardH * 0.21],
      [1525, topOffset + boardH * 0.25],
      [395, topOffset + boardH * 0.77],
      [960, topOffset + boardH * 0.79],
      [1525, topOffset + boardH * 0.76],
    ],
  };

  const slotList = SLOTS[n] || SLOTS[4];
  const nodeBeats = nodes.map((nd, idx) =>
    resolveBeatTime(props, nd.at, 0.06 + idx * (0.38 / Math.max(3, n)), durSec)
  );

  // Compute node geometries
  nodes.forEach((nd, idx) => {
    const [cx, cy] = slotList[idx];
    const tiltDeg = ((((_activeSceneSeed + idx * 31) % 9) - 4) * 0.9); // deterministic ±3.6 deg
    const pinX = cx;
    const pinY = cy - cardH / 2 + 16;
    nodeMap.set(nd.id, { ...nd, idx, cx, cy, w: cardW, h: cardH, tiltRad: (tiltDeg * Math.PI) / 180, pinX, pinY, beatT: nodeBeats[idx] });
  });

  // V4.0.1 Z-ORDER FIX: Draw connecting red detective strings FIRST (in background layer BEHIND all cards),
  // anchored cleanly at outer card edges so NO red string can EVER cross over any card title or note!
  const unknownArriveSec = new Map();
  const deferredLinkLabels = [];
  validLinks.forEach((lk, li) => {
    const a = nodeMap.get(lk.from);
    const b = nodeMap.get(lk.to);
    if (!a || !b) return;
    const minNodeReady = Math.max(a.beatT, b.beatT) + 0.14;
    const linkBeat = Math.max(
      minNodeReady,
      resolveBeatTime(props, lk.at, 0.34 + li * (0.36 / Math.max(1, validLinks.length)), durSec)
    );
    const lp = drawStroke(tSec, linkBeat, 0.42);
    if (b.unknown) {
      const prev = unknownArriveSec.get(b.id) ?? Infinity;
      unknownArriveSec.set(b.id, Math.min(prev, linkBeat + 0.34));
    }
    if (a.unknown) {
      const prev = unknownArriveSec.get(a.id) ?? Infinity;
      unknownArriveSec.set(a.id, Math.min(prev, linkBeat + 0.34));
    }
    if (lp <= 0.01) return;

    // Pick outer-edge anchor points facing each other (bottom->top for vertical links, side->side for horizontal)
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    let ax = a.cx;
    let ay = a.cy;
    let bx = b.cx;
    let by = b.cy;
    if (Math.abs(dy) >= Math.abs(dx) * 0.55) {
      ay = dy > 0 ? a.cy + a.h / 2 - 4 : a.cy - a.h / 2 + 4;
      by = dy > 0 ? b.cy - b.h / 2 + 4 : b.cy + b.h / 2 - 4;
    } else {
      ax = dx > 0 ? a.cx + a.w / 2 - 4 : a.cx - a.w / 2 + 4;
      bx = dx > 0 ? b.cx - b.w / 2 + 4 : b.cx + b.w / 2 - 4;
    }

    const midX = (ax + bx) / 2;
    const sag = Math.min(44, Math.max(16, Math.hypot(bx - ax, by - ay) * 0.08));
    const midY = (ay + by) / 2 + sag;

    if (rc) {
      const strD = rc.generator.curve(
        [
          [ax, ay],
          [midX, midY],
          [bx, by],
        ],
        {
          stroke: '#E04848',
          strokeWidth: 3.4,
          roughness: 1.05,
          seed: _activeSceneSeed + 1501 + li * 13,
        }
      );
      drawOnDrawable(ctx, rc, strD, lp, { stroke: '#E04848', strokeWidth: 3.4 });
    }

    if (lk.label && lp > 0.65) {
      deferredLinkLabels.push({ label: lk.label, midX, midY, lAlpha: clamp01((lp - 0.65) / 0.35) });
    }
  });

  // Draw solid opaque pinned cards ON TOP of strings so zero text is ever obscured
  nodes.forEach((nd) => {
    const g = nodeMap.get(nd.id);
    const pop = popEmphasis(tSec, g.beatT, 0.36, 1.4);
    if (pop.alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = pop.alpha;
    ctx.translate(g.cx, g.cy);
    ctx.rotate(g.tiltRad);
    ctx.scale(pop.scale, pop.scale);

    applyCardShadow(th);
    drawRoundedRect(-g.w / 2, -g.h / 2, g.w, g.h, 14);
    ctx.fillStyle = th.isLight ? '#FCFBF7' : '#1B1E25';
    ctx.fill();
    clearShadow();

    // Subtle hachure corner strip + Rough.js border (dashed if unknown)
    if (rc) {
      if (g.unknown) {
        ctx.save();
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = '#E04848';
        ctx.lineWidth = 3;
        drawRoundedRect(-g.w / 2 + 3, -g.h / 2 + 3, g.w - 6, g.h - 6, 12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else {
        const frameD = rc.generator.rectangle(-g.w / 2 + 2, -g.h / 2 + 2, g.w - 4, g.h - 4, {
          stroke: th.isLight ? 'rgba(20,21,24,0.28)' : 'rgba(242,239,233,0.22)',
          strokeWidth: 2,
          roughness: 1.05,
          seed: _activeSceneSeed + 1401 + g.idx * 17,
        });
        rc.draw(frameD);
      }
      if (props.showBackgroundGrid === true) {
        const cornerHat = rc.generator.rectangle(-g.w / 2 + 12, -g.h / 2 + 12, 46, 10, {
          fill: g.unknown ? 'rgba(224, 72, 72, 0.35)' : 'rgba(229, 169, 60, 0.32)',
          fillStyle: 'hachure',
          hachureGap: 5,
          stroke: 'none',
          seed: _activeSceneSeed + 1451 + g.idx,
        });
        rc.draw(cornerHat);
      }
    }

    // Icon or "?" badge
    const icBoxSize = 54;
    const icX = -g.w / 2 + 24;
    const icY = -12;
    drawRoundedRect(icX, icY - icBoxSize / 2, icBoxSize, icBoxSize, 13);
    ctx.fillStyle = g.unknown ? 'rgba(224, 72, 72, 0.16)' : 'rgba(229, 169, 60, 0.14)';
    ctx.fill();
    if (g.unknown) {
      ctx.fillStyle = '#E04848';
      ctx.font = fontSpec('mono', 32, 900);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', icX + icBoxSize / 2, icY + 2);
    } else {
      drawIcon(ctx, g.icon, icX + 12, icY - 15, 30, th.accent, 2.2);
    }

    // Label + note
    const txtX = icX + icBoxSize + 18;
    const txtMaxW = g.w / 2 - txtX - 20;
    const lblFs = fitFontSize(g.label, txtMaxW, 27, 19, 800, 'body');
    ctx.font = fontSpec('body', lblFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const lblLines = wrapTextLines(g.label, txtMaxW).slice(0, 2);
    const lblStartY = g.note ? -18 - ((lblLines.length - 1) * (lblFs * 1.15)) / 2 : -4 - ((lblLines.length - 1) * (lblFs * 1.15)) / 2;
    lblLines.forEach((ln, li) => {
      ctx.fillText(ln, txtX, lblStartY + li * (lblFs * 1.18));
    });

    if (g.note) {
      const nFs = fitFontSize(g.note, g.w - 48, 20, 15, 600, 'body');
      ctx.font = fontSpec('body', nFs, 600);
      ctx.fillStyle = g.unknown ? '#E04848' : th.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.note, -g.w / 2 + 24, g.h / 2 - 32);
    }

    // Red pushpin at top-center
    ctx.fillStyle = '#E04848';
    ctx.beginPath();
    ctx.arc(0, -g.h / 2 + 16, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-3, -g.h / 2 + 13, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });

  // Render optional link label pills in the clear gap between cards
  deferredLinkLabels.forEach((lbl) => {
    ctx.save();
    ctx.globalAlpha = lbl.lAlpha;
    ctx.font = fontSpec('body', 17, 700);
    const lw = ctx.measureText(lbl.label).width + 24;
    drawRoundedRect(lbl.midX - lw / 2, lbl.midY - 15, lw, 30, 999);
    ctx.fillStyle = th.isLight ? '#181A1F' : '#252934';
    ctx.fill();
    ctx.strokeStyle = '#E04848';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#F2EFE9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl.label, lbl.midX, lbl.midY + 1);
    ctx.restore();
  });

  // Unknown node 8 FPS boilSeed red Rough.js ellipse highlight once a string lands on it
  nodes.forEach((nd) => {
    if (!nd.unknown) return;
    const g = nodeMap.get(nd.id);
    const trig = unknownArriveSec.get(nd.id) ?? durSec * 0.62;
    const ep = drawStroke(tSec, trig, 0.40);
    if (rc && ep > 0.01) {
      const ell = rc.generator.ellipse(g.cx, g.cy, g.w + 96, g.h + 78, {
        stroke: '#E04848',
        strokeWidth: 4.0,
        roughness: 1.45,
        seed: boilSeed(_activeSceneSeed + 1621 + g.idx * 17, tSec, 8),
      });
      drawOnDrawable(ctx, rc, ell, ep, { stroke: '#E04848', strokeWidth: 4.0 });
    }
  });

  ctx.restore();
}

function drawSystemMap(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const kicker = cleanDisplayText(props.kicker || '');
  const title = cleanDisplayText(clipTextAtWord(props.title || '', 54));
  const rawNodes =
    Array.isArray(props.nodes) && props.nodes.length >= 3
      ? props.nodes.slice(0, 6)
      : [
          { id: 'client', label: 'Browser UI', role: 'client', icon: 'globe' },
          { id: 'api', label: 'Express API', role: 'service', icon: 'cpu' },
          { id: 'db', label: 'Project Store', role: 'data', icon: 'database' },
        ];
  const ROLE_ORDER = { client: 0, service: 1, data: 2, external: 3 };
  const ROLE_META = {
    client: { color: '#58A6FF', tag: 'CLIENT', defaultIcon: 'globe' },
    service: { color: '#E5A93C', tag: 'SERVICE', defaultIcon: 'cpu' },
    data: { color: '#2EAD6B', tag: 'DATA', defaultIcon: 'database' },
    external: { color: '#C084FC', tag: 'EXTERNAL', defaultIcon: 'zap' },
  };

  const nodes = rawNodes.map((nd, idx) => {
    const rk = ROLE_META[String(nd?.role || '').toLowerCase()] ? String(nd.role).toLowerCase() : 'service';
    return {
      id: String(nd?.id || `sys_${idx + 1}`).trim(),
      label: cleanDisplayText(clipTextAtWord(nd?.label || `Node ${idx + 1}`, 30)),
      role: rk,
      icon: sanitizeIconName(nd?.icon || ROLE_META[rk].defaultIcon, ROLE_META[rk].defaultIcon),
      origIdx: idx,
    };
  });

  const failureId = String(props.failureId || '').trim();
  const rawFlows = Array.isArray(props.flows) ? props.flows.slice(0, 6) : [];
  const validFlows = [];
  for (const fl of rawFlows) {
    const fId = String(fl?.from || '').trim();
    const tId = String(fl?.to || '').trim();
    if (nodes.some((n) => n.id === fId) && nodes.some((n) => n.id === tId) && fId !== tId) {
      validFlows.push({
        from: fId,
        to: tId,
        label: cleanDisplayText(clipTextAtWord(fl?.label || '', 22)),
        at: fl?.at || '',
      });
    }
  }
  if (validFlows.length === 0) {
    for (let i = 0; i < nodes.length - 1; i++) {
      validFlows.push({ from: nodes[i].id, to: nodes[i + 1].id, label: '', at: '' });
    }
  }

  const headIn = enterBlock(tSec, 0.02, 0.36, 18);
  ctx.save();

  if (isTransparent) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha * 0.92;
    drawRoundedRect(92, 66, WIDTH - 184, HEIGHT - 132, 26);
    ctx.fillStyle = th.isLight ? 'rgba(246, 243, 237, 0.94)' : 'rgba(18, 19, 22, 0.92)';
    ctx.fill();
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (kicker) drawEditorialKicker(kicker, th, headIn.alpha, 96, 'layers');
  if (title) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    const tFs = fitFontSize(title, 1480, 44, 28, 800, 'display');
    ctx.font = fontSpec('display', tFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, WIDTH / 2, (kicker ? 166 : 128) + headIn.y * 0.4);
    ctx.restore();
  }

  // Deterministic layered grid (1 row for 3-4 nodes; 2 clean rows for 5-6 nodes, ordered left-to-right by role)
  const ordered = [...nodes].sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) || (a.origIdx - b.origIdx));
  const n = ordered.length;
  const topY = title || kicker ? 250 : 195;
  const gridH = 910 - topY;
  const twoRows = n >= 5;
  const boxW = n === 3 ? 340 : n === 4 ? 295 : 320;
  const boxH = twoRows ? 182 : 210;

  const geomMap = new Map();
  if (!twoRows) {
    const gap = Math.min(140, Math.floor((WIDTH - 240 - n * boxW) / Math.max(1, n - 1)));
    const totalW = n * boxW + (n - 1) * gap;
    const startX = (WIDTH - totalW) / 2;
    const cy = topY + gridH * 0.48;
    ordered.forEach((nd, i) => {
      geomMap.set(nd.id, { ...nd, cx: startX + i * (boxW + gap) + boxW / 2, cy, w: boxW, h: boxH, idx: i });
    });
  } else {
    const topCount = Math.ceil(n / 2);
    const botCount = n - topCount;
    const rows = [
      { list: ordered.slice(0, topCount), cy: topY + gridH * 0.26 },
      { list: ordered.slice(topCount), cy: topY + gridH * 0.76 },
    ];
    rows.forEach((row, rIdx) => {
      const cnt = row.list.length;
      const gap = Math.min(180, Math.floor((WIDTH - 280 - cnt * boxW) / Math.max(1, cnt - 1)));
      const totalW = cnt * boxW + (cnt - 1) * gap;
      const startX = (WIDTH - totalW) / 2;
      row.list.forEach((nd, ci) => {
        geomMap.set(nd.id, {
          ...nd,
          cx: startX + ci * (boxW + gap) + boxW / 2,
          cy: row.cy,
          w: boxW,
          h: boxH,
          idx: rIdx * 3 + ci,
        });
      });
    });
  }

  // Draw flow connectors + animated amber data packets FIRST (behind boxes so borders stay super clean)
  validFlows.forEach((fl, fi) => {
    const a = geomMap.get(fl.from);
    const b = geomMap.get(fl.to);
    if (!a || !b) return;
    const flBeat = resolveBeatTime(props, fl.at, 0.18 + fi * (0.38 / Math.max(1, validFlows.length)), durSec);
    const fp = drawStroke(tSec, flBeat, 0.40);
    if (fp <= 0.01) return;

    // Anchor on facing edges
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const sameRow = Math.abs(dy) < 60;
    const isSkipArc = sameRow && Math.abs(b.idx - a.idx) > 1;
    const p0x = isSkipArc ? a.cx : sameRow ? a.cx + Math.sign(dx) * (a.w / 2 + 6) : a.cx;
    const p0y = isSkipArc ? a.cy - a.h / 2 - 8 : sameRow ? a.cy : a.cy + Math.sign(dy) * (a.h / 2 + 6);
    const p2x = isSkipArc ? b.cx : sameRow ? b.cx - Math.sign(dx) * (b.w / 2 + 12) : b.cx;
    const p2y = isSkipArc ? b.cy - b.h / 2 - 12 : sameRow ? b.cy : b.cy - Math.sign(dy) * (b.h / 2 + 12);

    const curveLift = isSkipArc ? -165 : sameRow ? (fi % 2 === 0 ? -34 : 34) : dx >= 0 ? -24 : 24;
    const p1x = (p0x + p2x) / 2;
    const p1y = (p0y + p2y) / 2 + curveLift;

    const isFailEdge = failureId && (fl.to === failureId || fl.from === failureId) && tSec >= durSec * 0.50;
    const edgeColor = isFailEdge ? '#D93829' : th.accent;

    if (rc) {
      const cD = rc.generator.curve(
        [
          [p0x, p0y],
          [p1x, p1y],
          [p2x, p2y],
        ],
        {
          stroke: edgeColor,
          strokeWidth: 3.2,
          roughness: 1.0,
          seed: _activeSceneSeed + 1701 + fi * 11,
        }
      );
      drawOnDrawable(ctx, rc, cD, fp, { stroke: edgeColor, strokeWidth: 3.2 });
    }

    // Arrowhead at p2
    if (fp > 0.78) {
      const ang = Math.atan2(p2y - p1y, p2x - p1x);
      const aAlpha = clamp01((fp - 0.78) / 0.22);
      ctx.save();
      ctx.globalAlpha = aAlpha;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p2x - Math.cos(ang - 0.45) * 15, p2y - Math.sin(ang - 0.45) * 15);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(p2x - Math.cos(ang + 0.45) * 15, p2y - Math.sin(ang + 0.45) * 15);
      ctx.stroke();
      ctx.restore();
    }

    // Deterministic animated amber data packet gliding along quadratic Bezier once arrow is drawn
    if (fp >= 0.85) {
      const u = ((tSec - flBeat) * 0.78 + fi * 0.31) % 1;
      for (let tr = 2; tr >= 0; tr--) {
        const tu = Math.max(0, u - tr * 0.045);
        const inv = 1 - tu;
        const px = inv * inv * p0x + 2 * inv * tu * p1x + tu * tu * p2x;
        const py = inv * inv * p0y + 2 * inv * tu * p1y + tu * tu * p2y;
        ctx.save();
        ctx.globalAlpha = tr === 0 ? 1 : tr === 1 ? 0.55 : 0.25;
        ctx.fillStyle = edgeColor;
        ctx.beginPath();
        ctx.arc(px, py, tr === 0 ? 7.5 : tr === 1 ? 5.2 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Flow label pill
    if (fl.label && fp > 0.55) {
      const lx = 0.25 * p0x + 0.5 * p1x + 0.25 * p2x;
      const ly = 0.25 * p0y + 0.5 * p1y + 0.25 * p2y;
      ctx.save();
      ctx.globalAlpha = clamp01((fp - 0.55) / 0.35);
      ctx.font = fontSpec('body', 16, 700);
      const lw = ctx.measureText(fl.label).width + 22;
      drawRoundedRect(lx - lw / 2, ly - 14, lw, 28, 999);
      ctx.fillStyle = th.isLight ? '#181A1F' : '#222630';
      ctx.fill();
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#F2EFE9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fl.label, lx, ly + 1);
      ctx.restore();
    }
  });

  // Draw system architecture node boxes
  const failTriggerSec = durSec * 0.48;
  ordered.forEach((nd) => {
    const g = geomMap.get(nd.id);
    const rm = ROLE_META[nd.role] || ROLE_META.service;
    const st = staggerProgress(tSec, g.idx, 0.04, 0.08, 0.34, 22);
    if (st.alpha <= 0.01) return;

    const isFailing = failureId && nd.id === failureId && tSec >= failTriggerSec;
    const fShake = isFailing ? computeMicroShake(tSec, failTriggerSec, 0.45, 3.0) : { dx: 0, dy: 0 };
    const borderCol = isFailing ? '#D93829' : rm.color;

    ctx.save();
    ctx.globalAlpha = st.alpha;
    ctx.translate(g.cx + fShake.dx, g.cy + st.y + fShake.dy);

    applyCardShadow(th);
    drawRoundedRect(-g.w / 2, -g.h / 2, g.w, g.h, 16);
    ctx.fillStyle = th.cardFill;
    ctx.fill();
    clearShadow();

    if (rc) {
      const boxD = rc.generator.rectangle(-g.w / 2 + 2, -g.h / 2 + 2, g.w - 4, g.h - 4, {
        stroke: borderCol,
        strokeWidth: isFailing ? 4 : 2.4,
        roughness: 1.0,
        seed: isFailing ? boilSeed(_activeSceneSeed + 1801 + g.idx, tSec, 8) : _activeSceneSeed + 1801 + g.idx * 13,
      });
      rc.draw(boxD);
    }

    // Role badge pill top-right
    const tagTxt = isFailing ? 'FAILURE' : rm.tag;
    ctx.font = fontSpec('mono', 13, 800);
    const tw = ctx.measureText(tagTxt).width + 20;
    drawRoundedRect(g.w / 2 - 14 - tw, -g.h / 2 + 14, tw, 24, 999);
    ctx.fillStyle = isFailing ? 'rgba(217, 56, 41, 0.22)' : 'rgba(242, 239, 233, 0.09)';
    ctx.fill();
    ctx.fillStyle = borderCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagTxt, g.w / 2 - 14 - tw / 2, -g.h / 2 + 26);

    // Lucide icon medallion
    const mSize = 58;
    drawRoundedRect(-mSize / 2, -g.h / 2 + 28, mSize, mSize, 15);
    ctx.fillStyle = isFailing ? 'rgba(217, 56, 41, 0.18)' : 'rgba(229, 169, 60, 0.12)';
    ctx.fill();
    drawIcon(ctx, isFailing ? 'alert' : g.icon, -17, -g.h / 2 + 40, 34, borderCol, 2.3);

    // Node label
    const lFs = fitFontSize(g.label, g.w - 36, 26, 18, 800, 'body');
    ctx.font = fontSpec('body', lFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lLines = wrapTextLines(g.label, g.w - 36).slice(0, 2);
    const lStartY = g.h / 2 - 44 - ((lLines.length - 1) * (lFs * 1.15)) / 2;
    lLines.forEach((ln, li) => {
      ctx.fillText(ln, 0, lStartY + li * (lFs * 1.18));
    });

    // 6 Rough.js fault burst lines around failure node
    if (isFailing && rc) {
      const burstP = drawStroke(tSec, failTriggerSec, 0.34);
      if (burstP > 0.01) {
        const rx = g.w / 2 + 16;
        const ry = g.h / 2 + 16;
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + 0.3;
          const x1 = Math.cos(ang) * rx;
          const y1 = Math.sin(ang) * ry;
          const x2 = Math.cos(ang) * (rx + 28);
          const y2 = Math.sin(ang) * (ry + 28);
          const ray = rc.generator.line(x1, y1, x2, y2, {
            stroke: '#D93829',
            strokeWidth: 3.4,
            roughness: 1.2,
            seed: boilSeed(_activeSceneSeed + 1901 + k * 7, tSec, 8),
          });
          drawOnDrawable(ctx, rc, ray, burstP, { stroke: '#D93829', strokeWidth: 3.4 });
        }
      }
    }

    ctx.restore();
  });

  ctx.restore();
}

function drawLayerPeel(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);

  const kicker = cleanDisplayText(props.kicker || 'BENEATH THE SURFACE');
  const rawLayers =
    Array.isArray(props.layers) && props.layers.length >= 2
      ? props.layers.slice(0, 3)
      : [
          { label: 'Marketing Surface', note: 'Polished pitch deck', icon: 'sparkles' },
          { label: 'Hidden Bottleneck', note: 'Manual work behind the scenes', icon: 'layers' },
        ];
  const core = props.core && typeof props.core === 'object'
    ? props.core
    : { label: 'The Real Mechanism', note: 'Simple deterministic core', icon: 'cpu' };

  const layers = rawLayers.map((ly, i) => ({
    label: cleanDisplayText(clipTextAtWord(ly?.label || `Layer ${i + 1}`, 42)),
    note: cleanDisplayText(clipTextAtWord(ly?.note || '', 58)),
    icon: sanitizeIconName(ly?.icon || 'layers', 'layers'),
    at: ly?.at || '',
  }));

  const peelBeats = layers.map((ly, i) =>
    resolveBeatTime(props, ly.at, 0.22 + i * (0.48 / Math.max(2, layers.length)), durSec)
  );

  // Cumulative zoom (1.0 -> 1.07 -> 1.14) as upper layers peel away
  let peelZoom = 1.0;
  const stepZoom = 0.14 / Math.max(1, layers.length);
  for (let i = 0; i < layers.length; i++) {
    const zp = resolveEase('power2.inOut')(clamp01((tSec - peelBeats[i]) / 0.50));
    peelZoom += zp * stepZoom;
  }

  const headIn = enterBlock(tSec, 0.02, 0.36, 18);
  const cardW = 940;
  const cardH = 440;
  const centerX = WIDTH / 2;
  const centerY = 560;

  ctx.save();
  if (kicker) {
    drawEditorialKicker(kicker, th, headIn.alpha, 100, 'layers');
  }

  // Apply gentle zoom into the core as layers peel
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(peelZoom, peelZoom);
  ctx.translate(-centerX, -centerY);

  const lastPeelEnd = (peelBeats[peelBeats.length - 1] || durSec * 0.65) + 0.38;
  const coreRevealed = tSec >= lastPeelEnd - 0.15;
  const corePulse = coreRevealed ? 1.0 + 0.022 * Math.sin((tSec - lastPeelEnd) * 4.5) : 1.0;

  // 1) Draw CORE card at bottom of stack
  {
    const coreLabel = cleanDisplayText(clipTextAtWord(core.label || 'THE REAL CORE', 44));
    const coreNote = cleanDisplayText(clipTextAtWord(core.note || '', 62));
    const coreIcon = sanitizeIconName(core.icon || 'cpu', 'cpu');
    const cOff = layers.length * 16;

    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    ctx.translate(centerX + cOff * 0.5, centerY + cOff * 0.5);
    ctx.scale(corePulse, corePulse);

    applyCardShadow(th);
    drawRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
    ctx.fillStyle = th.isLight ? '#181A1F' : '#1E1A1A';
    ctx.fill();
    clearShadow();

    if (rc) {
      const cBorder = rc.generator.rectangle(-cardW / 2 + 4, -cardH / 2 + 4, cardW - 8, cardH - 8, {
        stroke: '#D93829',
        strokeWidth: 4.2,
        roughness: 1.25,
        seed: coreRevealed ? boilSeed(_activeSceneSeed + 2001, tSec, 8) : _activeSceneSeed + 2001,
      });
      rc.draw(cBorder);
    }

    // CORE badge
    ctx.font = fontSpec('mono', 16, 800);
    const bw = 132;
    drawRoundedRect(-bw / 2, -cardH / 2 + 34, bw, 32, 999);
    ctx.fillStyle = 'rgba(217, 56, 41, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#D93829';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#F05545';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(localizeLabel('THE CORE', props), 0, -cardH / 2 + 51);

    drawRoundedRect(-40, -90, 80, 80, 20);
    ctx.fillStyle = 'rgba(229, 169, 60, 0.16)';
    ctx.fill();
    drawIcon(ctx, coreIcon, -22, -72, 44, '#E5A93C', 2.4);

    const fs = fitFontSize(coreLabel, cardW - 110, 48, 28, 800, 'display');
    ctx.font = fontSpec('display', fs, 800);
    ctx.fillStyle = '#F2EFE9';
    ctx.fillText(coreLabel, 0, 44);

    if (coreNote) {
      const nFs = fitFontSize(coreNote, cardW - 120, 27, 19, 600, 'body');
      ctx.font = fontSpec('body', nFs, 600);
      ctx.fillStyle = '#E5A93C';
      ctx.fillText(coreNote, 0, 108);
    }
    ctx.restore();
  }

  // 2) Draw upper layers from deepest (layers.length - 1) up to surface (0) so surface renders on top!
  for (let i = layers.length - 1; i >= 0; i--) {
    const ly = layers[i];
    const peelT = peelBeats[i];
    const rawPeel = clamp01((tSec - peelT) / 0.56);
    if (rawPeel >= 0.995) continue;

    const pEase = resolveEase('power3.in')(rawPeel);
    const depthFromCore = layers.length - i;
    const baseOffX = -depthFromCore * 18;
    const baseOffY = -depthFromCore * 16;

    const tx = centerX + baseOffX + lerp(0, 680, pEase);
    const ty = centerY + baseOffY + lerp(0, -390, pEase);
    const rot = lerp(0, (18 * Math.PI) / 180, pEase);
    const skewX = lerp(0, -0.22, pEase);
    const alpha = headIn.alpha * (1 - clamp01((rawPeel - 0.35) / 0.65));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.transform(1, 0, skewX, 1, 0, 0);

    applyCardShadow(th);
    drawRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
    ctx.fillStyle = i === 0 ? (th.isLight ? '#FFFFFF' : '#222630') : (th.isLight ? '#F2EFE9' : '#1B1E26');
    ctx.fill();
    clearShadow();

    if (rc) {
      const lBorder = rc.generator.rectangle(-cardW / 2 + 3, -cardH / 2 + 3, cardW - 6, cardH - 6, {
        stroke: i === 0 ? th.accent : th.cardBorder,
        strokeWidth: 2.6,
        roughness: 1.05,
        seed: _activeSceneSeed + 2051 + i * 19,
      });
      rc.draw(lBorder);
    }

    // Layer pill top-left (localized for TR: KATMAN 01, KATMAN 02...)
    const pillTxt = isTurkishProps(props) ? `KATMAN 0${i + 1}` : `LAYER 0${i + 1}`;
    ctx.font = fontSpec('mono', 15, 800);
    const pw = Math.max(118, ctx.measureText(pillTxt).width + 32);
    drawRoundedRect(-cardW / 2 + 32, -cardH / 2 + 30, pw, 30, 999);
    ctx.fillStyle = th.badgeFill;
    ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, -cardW / 2 + 32 + pw / 2, -cardH / 2 + 46);

    // Subtle folded peel-tab corner hint top-right
    ctx.fillStyle = 'rgba(229, 169, 60, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cardW / 2 - 54, -cardH / 2);
    ctx.lineTo(cardW / 2, -cardH / 2 + 54);
    ctx.lineTo(cardW / 2 - 54, -cardH / 2 + 54);
    ctx.closePath();
    ctx.fill();

    drawRoundedRect(-38, -94, 76, 76, 19);
    ctx.fillStyle = 'rgba(229, 169, 60, 0.14)';
    ctx.fill();
    drawIcon(ctx, ly.icon, -20, -76, 40, th.accent, 2.3);

    const fs = fitFontSize(ly.label, cardW - 110, 46, 26, 800, 'display');
    ctx.font = fontSpec('display', fs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ly.label, 0, 38);

    if (ly.note) {
      const nFs = fitFontSize(ly.note, cardW - 120, 26, 18, 600, 'body');
      ctx.font = fontSpec('body', nFs, 600);
      ctx.fillStyle = th.muted;
      ctx.fillText(ly.note, 0, 102);
    }

    ctx.restore();
  }

  ctx.restore(); // end peel zoom

  // Depth tracker dots along bottom safe zone
  const totalDots = layers.length + 1;
  const activeDepth = peelBeats.filter((bt) => tSec >= bt + 0.28).length;
  const dotSpacing = 124;
  const startDotX = WIDTH / 2 - ((totalDots - 1) * dotSpacing) / 2;
  const dotY = 935;
  for (let d = 0; d < totalDots; d++) {
    const isAct = d === activeDepth;
    const isDone = d < activeDepth;
    const isTrLp = isTurkishProps(props);
    const lbl = d === totalDots - 1 ? (isTrLp ? 'ÇEKİRDEK' : 'CORE') : isTrLp ? `K0${d + 1}` : `L0${d + 1}`;
    ctx.save();
    ctx.globalAlpha = isDone ? 0.38 : 1;
    ctx.fillStyle = isAct ? (d === totalDots - 1 ? '#D93829' : th.accent) : th.muted;
    ctx.beginPath();
    ctx.arc(startDotX + d * dotSpacing, dotY, isAct ? 7 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = fontSpec('mono', 14, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(lbl, startDotX + d * dotSpacing, dotY + 14);
    ctx.restore();
  }

  ctx.restore();
}

function drawLoopCycle(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const kicker = cleanDisplayText(props.kicker || '');
  const title = cleanDisplayText(clipTextAtWord(props.title || '', 54));
  const centerLabel = cleanDisplayText(clipTextAtWord(props.centerLabel || 'FEEDBACK LOOP', 24)).toUpperCase();
  const rawNodes =
    Array.isArray(props.nodes) && props.nodes.length >= 3
      ? props.nodes.slice(0, 5)
      : [
          { label: 'Ship Tool', icon: 'rocket' },
          { label: 'Publish Proof', icon: 'video' },
          { label: 'Grow Trust', icon: 'trending_up' },
          { label: 'Fund Next Build', icon: 'dollar' },
        ];
  const nodes = rawNodes.map((nd, i) => ({
    label: cleanDisplayText(clipTextAtWord(nd?.label || `Stage ${i + 1}`, 28)),
    icon: sanitizeIconName(nd?.icon || 'sparkles', 'sparkles'),
    at: nd?.at || '',
  }));
  const n = nodes.length;
  const amplifyIndex =
    Number.isInteger(Number(props.amplifyIndex)) && Number(props.amplifyIndex) >= 0 && Number(props.amplifyIndex) < n
      ? Number(props.amplifyIndex)
      : -1;

  const headIn = enterBlock(tSec, 0.02, 0.36, 18);

  ctx.save();
  if (isTransparent) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha * 0.92;
    drawRoundedRect(110, 68, WIDTH - 220, HEIGHT - 136, 28);
    ctx.fillStyle = th.isLight ? 'rgba(246, 243, 237, 0.94)' : 'rgba(18, 19, 22, 0.92)';
    ctx.fill();
    ctx.strokeStyle = th.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  if (kicker) drawEditorialKicker(kicker, th, headIn.alpha, 92, 'zap');
  if (title) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    const tFs = fitFontSize(title, 1480, 44, 28, 800, 'display');
    ctx.font = fontSpec('display', tFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, WIDTH / 2, (kicker ? 162 : 126) + headIn.y * 0.4);
    ctx.restore();
  }

  const ocx = WIDTH / 2;
  const ocy = title || kicker ? 578 : 548;
  const rx = 470;
  const ry = 250;

  // Faint orbital guide ellipse + center label ring
  ctx.save();
  ctx.globalAlpha = headIn.alpha * 0.28;
  ctx.strokeStyle = th.muted;
  ctx.setLineDash([8, 10]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(ocx, ocy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  if (centerLabel) {
    ctx.save();
    ctx.globalAlpha = headIn.alpha;
    if (rc) {
      const cRing = rc.generator.ellipse(ocx, ocy, 240, 106, {
        stroke: th.accent,
        strokeWidth: 2,
        roughness: 1.0,
        seed: _activeSceneSeed + 2201,
      });
      rc.draw(cRing);
    }
    const cFs = fitFontSize(centerLabel, 210, 22, 15, 800, 'mono');
    ctx.font = fontSpec('mono', cFs, 800);
    ctx.fillStyle = th.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centerLabel, ocx, ocy);
    ctx.restore();
  }

  const nodeBeats = nodes.map((nd, idx) =>
    resolveBeatTime(props, nd.at, 0.08 + idx * (0.42 / Math.max(3, n)), durSec)
  );
  const nodeAngles = nodes.map((_, idx) => -Math.PI / 2 + (idx / n) * Math.PI * 2);
  const orbitReadySec = (nodeBeats[n - 1] || durSec * 0.45) + 0.34;
  const tokenActive = tSec >= orbitReadySec;
  const tokenAngle = -Math.PI / 2 + Math.max(0, tSec - orbitReadySec) * 1.45;

  // Curved Rough.js clockwise orbital arrows between consecutive nodes
  for (let i = 0; i < n; i++) {
    const a1 = nodeAngles[i] + 0.30;
    const a2 = nodeAngles[i] + (Math.PI * 2) / n - 0.30;
    const arcBeat = nodeBeats[i] + 0.14;
    const ap = drawStroke(tSec, arcBeat, 0.38);
    if (ap <= 0.01) continue;

    const pts = [];
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      const ang = lerp(a1, a2, s / steps);
      pts.push([ocx + Math.cos(ang) * rx, ocy + Math.sin(ang) * ry]);
    }
    if (rc) {
      const arcD = rc.generator.curve(pts, {
        stroke: th.accent,
        strokeWidth: 3.4,
        roughness: 1.05,
        seed: _activeSceneSeed + 2241 + i * 13,
      });
      drawOnDrawable(ctx, rc, arcD, ap, { stroke: th.accent, strokeWidth: 3.4 });
    }
    if (ap > 0.8) {
      const endPt = pts[pts.length - 1];
      const prevPt = pts[pts.length - 2];
      const headAng = Math.atan2(endPt[1] - prevPt[1], endPt[0] - prevPt[0]);
      ctx.save();
      ctx.globalAlpha = clamp01((ap - 0.8) / 0.2);
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(endPt[0] - Math.cos(headAng - 0.5) * 15, endPt[1] - Math.sin(headAng - 0.5) * 15);
      ctx.lineTo(endPt[0], endPt[1]);
      ctx.lineTo(endPt[0] - Math.cos(headAng + 0.5) * 15, endPt[1] - Math.sin(headAng + 0.5) * 15);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Orbiting amber energy token with glowing comet trail
  if (tokenActive) {
    for (let tr = 4; tr >= 0; tr--) {
      const ang = tokenAngle - tr * 0.075;
      const tx = ocx + Math.cos(ang) * rx;
      const ty = ocy + Math.sin(ang) * ry;
      ctx.save();
      ctx.globalAlpha = tr === 0 ? 1 : (5 - tr) * 0.14;
      ctx.fillStyle = tr === 0 ? '#F2EFE9' : th.accent;
      ctx.shadowColor = th.accent;
      ctx.shadowBlur = tr === 0 ? 22 : 10;
      ctx.beginPath();
      ctx.arc(tx, ty, tr === 0 ? 10 : Math.max(3.5, 9 - tr * 1.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Draw cycle node cards
  const cardW = n >= 5 ? 268 : 296;
  const cardH = 114;
  nodes.forEach((nd, i) => {
    const pop = popEmphasis(tSec, nodeBeats[i], 0.36, 1.4);
    if (pop.alpha <= 0.01) return;
    const ang = nodeAngles[i];
    const nx = ocx + Math.cos(ang) * rx;
    const ny = ocy + Math.sin(ang) * ry;

    // Amplify pulse when orbiting token passes over amplifyIndex
    let ampBoost = 0;
    if (i === amplifyIndex && tokenActive) {
      const diff = Math.abs(Math.atan2(Math.sin(tokenAngle - ang), Math.cos(tokenAngle - ang)));
      ampBoost = clamp01(1 - diff / 0.55);
    }

    const totalScale = pop.scale * (1 + ampBoost * 0.10);
    const isAmpNode = i === amplifyIndex;

    ctx.save();
    ctx.globalAlpha = pop.alpha;
    ctx.translate(nx, ny);
    ctx.scale(totalScale, totalScale);

    // Expanding amber ring ripple on amplify hit
    if (ampBoost > 0.05) {
      ctx.save();
      ctx.globalAlpha = ampBoost * 0.65;
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 3.5;
      const grow = (1 - ampBoost) * 32 + 12;
      drawRoundedRect(-cardW / 2 - grow, -cardH / 2 - grow, cardW + grow * 2, cardH + grow * 2, 22);
      ctx.stroke();
      ctx.restore();
    }

    applyCardShadow(th);
    drawRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 18);
    ctx.fillStyle = th.cardFill;
    ctx.fill();
    clearShadow();

    if (rc) {
      const nBox = rc.generator.rectangle(-cardW / 2 + 2, -cardH / 2 + 2, cardW - 4, cardH - 4, {
        stroke: isAmpNode ? th.accent : th.cardBorder,
        strokeWidth: isAmpNode ? 3.4 : 2,
        roughness: 1.0,
        seed: _activeSceneSeed + 2301 + i * 17,
      });
      rc.draw(nBox);
    }

    const icBox = 54;
    drawRoundedRect(-cardW / 2 + 18, -icBox / 2, icBox, icBox, 14);
    ctx.fillStyle = isAmpNode ? 'rgba(229, 169, 60, 0.22)' : 'rgba(229, 169, 60, 0.12)';
    ctx.fill();
    drawIcon(ctx, nd.icon, -cardW / 2 + 30, -15, 30, th.accent, 2.3);

    const lblX = -cardW / 2 + 18 + icBox + 16;
    const lblMaxW = cardW / 2 - lblX - 16;
    const lFs = fitFontSize(nd.label, lblMaxW, 25, 17, 800, 'body');
    ctx.font = fontSpec('body', lFs, 800);
    ctx.fillStyle = th.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const lLines = wrapTextLines(nd.label, lblMaxW).slice(0, 2);
    const lStartY = -((lLines.length - 1) * (lFs * 1.15)) / 2;
    lLines.forEach((ln, li) => {
      ctx.fillText(ln, lblX, lStartY + li * (lFs * 1.18));
    });

    ctx.restore();
  });

  ctx.restore();
}

function drawBeforeAfterWipe(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = currentMs / 1000;
  const durSec = Math.max(0.4, durationMs / 1000);
  const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

  const kicker = cleanDisplayText(props.kicker || '');
  const before = props.before && typeof props.before === 'object'
    ? props.before
    : { label: 'BEFORE', detail: '40 minutes per render', icon: 'clock', points: ['Manual keyframes', 'Audio drift'] };
  const after = props.after && typeof props.after === 'object'
    ? props.after
    : { label: 'AFTER', detail: '20 FPS parallel engine', icon: 'rocket', points: ['Word-locked beats', 'Zero drift'] };

  const wipeBeat = resolveBeatTime(props, props.wipeAt, 0.40, durSec);
  const wipeP = resolveEase('power3.inOut')(clamp01((tSec - wipeBeat) / 0.65));
  const headIn = enterBlock(tSec, 0.02, 0.34, 18);

  const stageX = 110;
  const stageY = kicker ? 156 : 104;
  const stageW = WIDTH - 220;
  const stageH = HEIGHT - stageY - 96;

  // 65-degree diagonal cut x-positions sweeping cleanly across the stage card
  const tiltDx = Math.round(stageH / Math.tan((65 * Math.PI) / 180)); // ~380px horizontal run for 65 deg
  const cutTopX = lerp(stageX - 80, stageX + stageW + tiltDx + 80, wipeP);
  const cutBotX = cutTopX - tiltDx;

  const drawWorldPanel = (sideObj, isAfter) => {
    const lbl = smartUpper(localizeLabel(clipTextAtWord(sideObj.label || (isAfter ? 'AFTER' : 'BEFORE'), 34), props));
    const detail = cleanDisplayText(clipTextAtWord(sideObj.detail || '', 58));
    const iconName = sanitizeIconName(sideObj.icon || (isAfter ? 'rocket' : 'clock'), isAfter ? 'rocket' : 'clock');
    const pts = Array.isArray(sideObj.points)
      ? sideObj.points.slice(0, 3).map((pt) => cleanDisplayText(clipTextAtWord(pt, 48))).filter(Boolean)
      : [];

    // World background inside stage frame
    drawRoundedRect(stageX, stageY, stageW, stageH, 24);
    if (isAfter) {
      ctx.fillStyle = th.isLight ? '#F8F4EC' : '#1A1C24';
    } else {
      ctx.fillStyle = th.isLight ? '#DFDDD7' : '#141519';
    }
    ctx.fill();

    // Subtle ambient wash inside AFTER world
    if (isAfter) {
      const g = ctx.createRadialGradient(WIDTH / 2, stageY + stageH * 0.42, 40, WIDTH / 2, stageY + stageH * 0.42, stageW * 0.55);
      g.addColorStop(0, 'rgba(229, 169, 60, 0.16)');
      g.addColorStop(1, 'rgba(229, 169, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(stageX, stageY, stageW, stageH);
    }

    // Outer border
    if (rc) {
      const fD = rc.generator.rectangle(stageX + 4, stageY + 4, stageW - 8, stageH - 8, {
        stroke: isAfter ? th.accent : 'rgba(154, 157, 166, 0.25)',
        strokeWidth: isAfter ? 3.8 : 2,
        roughness: 1.0,
        seed: _activeSceneSeed + (isAfter ? 2501 : 2401),
      });
      rc.draw(fD);
    }

    // Top status pill
    const pillTxt = localizeLabel(isAfter ? 'AFTER · TRANSFORMATION' : 'BEFORE · BASELINE', props);
    ctx.font = fontSpec('mono', 17, 800);
    const pw = ctx.measureText(pillTxt).width + 38;
    const py = stageY + 52;
    drawRoundedRect(WIDTH / 2 - pw / 2, py, pw, 36, 999);
    ctx.fillStyle = isAfter ? 'rgba(229, 169, 60, 0.20)' : 'rgba(154, 157, 166, 0.14)';
    ctx.fill();
    ctx.strokeStyle = isAfter ? th.accent : 'rgba(154, 157, 166, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = isAfter ? th.accent : th.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, WIDTH / 2, py + 19);

    // Icon medallion
    const mSize = 86;
    const my = py + 62;
    drawRoundedRect(WIDTH / 2 - mSize / 2, my, mSize, mSize, 22);
    ctx.fillStyle = isAfter ? 'rgba(229, 169, 60, 0.18)' : 'rgba(154, 157, 166, 0.12)';
    ctx.fill();
    drawIcon(ctx, iconName, WIDTH / 2 - 22, my + 21, 44, isAfter ? th.accent : th.muted, 2.4);

    // Main world headline
    const lFs = fitFontSize(lbl, stageW - 180, 64, 34, 900, 'display');
    ctx.font = fontSpec('display', lFs, 900);
    ctx.fillStyle = isAfter ? th.text : th.isLight ? '#5B5E66' : '#7B808C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lbl, WIDTH / 2, my + mSize + 58);

    // Detail subtitle
    if (detail) {
      const dFs = fitFontSize(detail, stageW - 200, 32, 22, 600, 'body');
      ctx.font = fontSpec('body', dFs, 600);
      ctx.fillStyle = isAfter ? th.accent : th.muted;
      ctx.fillText(detail, WIDTH / 2, my + mSize + 114);
    }

    // Bullet points row/cards (max 3)
    if (pts.length > 0) {
      const pCount = pts.length;
      const pGap = 24;
      const pCardW = Math.min(440, Math.floor((stageW - 140 - pGap * (pCount - 1)) / pCount));
      const pCardH = 112;
      const pTotalW = pCount * pCardW + (pCount - 1) * pGap;
      const pStartX = WIDTH / 2 - pTotalW / 2;
      const pTopY = stageY + stageH - 178;

      pts.forEach((ptText, pi) => {
        const st = isAfter
          ? staggerProgress(tSec, pi, wipeBeat + 0.24, 0.12, 0.32, 20)
          : enterBlock(tSec, 0.10 + pi * 0.08, 0.30, 14);
        if (st.alpha <= 0.01) return;

        const cx = pStartX + pi * (pCardW + pGap);
        const cy = pTopY + st.y;
        ctx.save();
        ctx.globalAlpha = st.alpha;
        drawRoundedRect(cx, cy, pCardW, pCardH, 16);
        ctx.fillStyle = isAfter
          ? th.isLight ? '#FFFFFF' : 'rgba(242, 239, 233, 0.07)'
          : th.isLight ? 'rgba(20, 21, 24, 0.05)' : 'rgba(255, 255, 255, 0.03)';
        ctx.fill();
        ctx.strokeStyle = isAfter ? 'rgba(229, 169, 60, 0.45)' : 'rgba(154, 157, 166, 0.20)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        drawIcon(ctx, isAfter ? 'check' : 'x', cx + 22, cy + pCardH / 2 - 14, 28, isAfter ? '#2EAD6B' : '#D93829', 2.6);
        const pFs = fitFontSize(ptText, pCardW - 80, 24, 17, 700, 'body');
        ctx.font = fontSpec('body', pFs, 700);
        ctx.fillStyle = isAfter ? th.text : th.muted;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ptText, cx + 62, cy + pCardH / 2 + 1);
        ctx.restore();
      });
    }
  };

  ctx.save();
  if (kicker) {
    drawEditorialKicker(kicker, th, headIn.alpha, 96, 'sparkles');
  }

  ctx.globalAlpha = headIn.alpha;

  // Clip everything inside the rounded stage frame (keeps ProRes 4444 alpha corners [0,0,0,0]!)
  ctx.save();
  drawRoundedRect(stageX, stageY, stageW, stageH, 24);
  ctx.clip();

  // 1) Draw BEFORE world across entire stage
  drawWorldPanel(before, false);

  // 2) Draw AFTER world clipped cleanly to the left of the 65-degree sweeping wipe boundary
  if (wipeP > 0.002) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(stageX - 100, stageY - 40);
    ctx.lineTo(cutTopX, stageY - 40);
    ctx.lineTo(cutBotX, stageY + stageH + 40);
    ctx.lineTo(stageX - 100, stageY + stageH + 40);
    ctx.closePath();
    ctx.clip();
    drawWorldPanel(after, true);
    ctx.restore();
  }

  // 3) Draw bold 65-degree Rough.js divider line while sweeping across stage
  if (wipeP > 0.01 && wipeP < 0.99 && rc) {
    const wipeLine = rc.generator.line(cutTopX, stageY - 12, cutBotX, stageY + stageH + 12, {
      stroke: th.accent,
      strokeWidth: 8,
      roughness: 1.35,
      seed: boilSeed(_activeSceneSeed + 2601, tSec, 8),
    });
    const wipeEdge = rc.generator.line(cutTopX + 8, stageY - 12, cutBotX + 8, stageY + stageH + 12, {
      stroke: '#D93829',
      strokeWidth: 3.5,
      roughness: 1.15,
      seed: boilSeed(_activeSceneSeed + 2631, tSec, 8),
    });
    rc.draw(wipeLine);
    rc.draw(wipeEdge);
  }

  ctx.restore(); // end stage frame clip
  ctx.restore();
}

/**
 * Deterministic 16:9 frame renderer invoked by graphics-renderer.js for each frame.
 * Supports 2.5D fake parallax, cameraMove (zoom_in|zoom_out|pan_left|pan_right),
 * layout (centered|split_left|split_right), themes (dark_slate|newsprint), ProRes 4444 alpha & Chroma Green.
 */
window.renderGraphic = function renderGraphic(template, props, currentMs, durationMs) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  const p = props || {};
  _activeProps = p;
  _activeLang = isTurkishProps(p) ? 'tr' : 'en';
  _activeTone = String(p.tone || p._tone || 'documentary').trim().toLowerCase() || 'documentary';
  _activeSceneSeed = computeDeterministicSeed(
    `${template}|${p._sceneSeedKey || p.title || p.claim || p.question || p.header || p.headline || p.text || p.quote || p.filename || p.url || p.kicker || ''}`
  );
  // Guarantee Frame 0 (0ms) never flashes a blank empty grid before entrance ramps in!
  const effectiveMs = template !== 'broll_placeholder' && !p.seamlessLoop ? Math.max(55, currentMs) : currentMs;
  realisticUiKit.setUiFrameTime(effectiveMs / 1000, Math.max(0.4, durationMs / 1000));
  const isChroma = Boolean(p.chromaGreen || p.backgroundMode === 'chroma_green');
  const isTransparent = !isChroma && Boolean(p.transparent || p.backgroundMode === 'capcut_overlay');
  const progress = clamp01(effectiveMs / Math.max(1, durationMs));
  const motionP = p.seamlessLoop ? 0.5 - 0.5 * Math.cos(progress * Math.PI * 2) : cinematicCameraEase(progress);

  // V5.0.1 Living Canvas subtle documentary camera zoom (1.00 -> 1.028 ease-in-out)
  const defaultCamMove =
    (Number(p._sceneIndex ?? _activeSceneSeed) || 0) % 2 === 1 ? 'zoom_out' : 'zoom_in';
  const camMove = String(p.cameraMove || defaultCamMove).trim().toLowerCase();
  const skipGlobalZoom = template === 'brand_alert_cards' || template === 'brand_alert_trio';
  const defaultZoomSpan = 1.028;

  let bgScale = 1.0;
  let bgPanX = 0;
  let bgPanY = 0;
  let fgScale = 1.0;
  let fgPanX = 0;
  let fgPanY = 0;

  if (!skipGlobalZoom) {
    if (camMove === 'zoom_out') {
      bgScale = lerp(1.02, 1.0, motionP);
      fgScale = lerp(Number(p.cameraZoomTo) || defaultZoomSpan, 1.0, motionP);
      fgPanY = lerp(-4, 4, motionP);
    } else if (camMove === 'pan_left') {
      bgScale = 1.02;
      bgPanX = lerp(14, -14, motionP);
      fgScale = 1.03;
      fgPanX = lerp(36, -36, motionP);
    } else if (camMove === 'pan_right') {
      bgScale = 1.02;
      bgPanX = lerp(-14, 14, motionP);
      fgScale = 1.03;
      fgPanX = lerp(-36, 36, motionP);
    } else {
      bgScale = lerp(1.0, p.seamlessLoop ? 1.018 : 1.02, motionP);
      fgScale = lerp(1.0, Number(p.cameraZoomTo) || defaultZoomSpan, motionP);
      fgPanY = lerp(4, -4, motionP);
    }
  }

  if (isChroma) {
    ctx.fillStyle = COLORS.chromaGreen;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  } else if (!isTransparent) {
    drawEditorialBackdrop(p.accentColor || COLORS.amber, bgScale, getThemePalette(p), bgPanX, bgPanY, p.showBackgroundGrid === true);
  }

  const tSec = currentMs / 1000;
  const durSec = Math.max(0.2, durationMs / 1000);
  const useExitFade = template !== 'broll_placeholder' && !p.seamlessLoop && p.disableExitFade !== true;
  const customExitWindow = Number(p.exitFadeMs) > 0 ? Number(p.exitFadeMs) / 1000 : 0.28;
  const exitState = useExitFade ? exitFade(tSec, durSec, customExitWindow) : { alpha: 1, scale: 1, y: 0 };

  // Layout placement ("centered" | "split_left" | "split_right") for CapCut side-by-side overlays
  const layoutMode = String(p.layout || 'centered').trim().toLowerCase();
  const layoutScale = layoutMode === 'split_left' || layoutMode === 'split_right' ? 0.62 : 1.0;
  const layoutOffsetX =
    layoutMode === 'split_left' ? -WIDTH * 0.20 : layoutMode === 'split_right' ? WIDTH * 0.20 : 0;

  // Ambient Micro-Drift ("living world breath"): subtle deterministic drift even during hold frames
  const useAmbientDrift = template !== 'broll_placeholder' && !p.seamlessLoop && p.disableAmbientDrift !== true;
  const drift = useAmbientDrift
    ? ambientMicroDrift(_activeSceneSeed, tSec, { transparent: isTransparent })
    : { dx: 0, dy: 0, scale: 1.0 };

  ctx.save();
  ctx.globalAlpha = exitState.alpha;
  ctx.translate(WIDTH / 2 + layoutOffsetX + fgPanX + drift.dx, HEIGHT / 2 + fgPanY + exitState.y + drift.dy);
  ctx.scale(fgScale * layoutScale * exitState.scale * drift.scale, fgScale * layoutScale * exitState.scale * drift.scale);
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);

  if (template === 'rolling_counter') {
    drawRollingCounter(p, effectiveMs, durationMs);
  } else if (template === 'bar_chart') {
    drawBarChart(p, effectiveMs, durationMs);
  } else if (template === 'brand_comparison' || template === 'brand_vs') {
    drawBrandComparison(p, effectiveMs, durationMs);
  } else if (template === 'brand_alert_cards' || template === 'brand_alert_trio') {
    drawBrandAlertCards(p, effectiveMs, durationMs);
  } else if (template === 'park_outside_hazard' || template === 'warning_banner') {
    drawParkOutsideHazard(p, effectiveMs, durationMs);
  } else if (template === 'headline_card' || template === 'evidence_card') {
    drawHeadlineCard(p, effectiveMs, durationMs);
  } else if (template === 'timeline_strip') {
    drawTimelineStrip(p, effectiveMs, durationMs);
  } else if (template === 'stat_grid') {
    drawStatGrid(p, effectiveMs, durationMs);
  } else if (template === 'progress_meter') {
    drawProgressMeter(p, effectiveMs, durationMs);
  } else if (template === 'versus_split') {
    drawVersusSplit(p, effectiveMs, durationMs);
  } else if (template === 'checklist_card') {
    drawChecklistCard(p, effectiveMs, durationMs);
  } else if (template === 'line_chart') {
    drawLineChart(p, effectiveMs, durationMs);
  } else if (template === 'callout_zoom') {
    drawCalloutZoom(p, effectiveMs, durationMs);
  } else if (template === 'process_flow') {
    drawProcessFlow(p, effectiveMs, durationMs);
  } else if (template === 'spectrum_gauge') {
    drawSpectrumGauge(p, effectiveMs, durationMs);
  } else if (template === 'kinetic_beat') {
    drawKineticBeat(p, effectiveMs, durationMs);
  } else if (template === 'quote_card') {
    drawQuoteCard(p, effectiveMs, durationMs);
  } else if (template === 'code_window') {
    drawCodeWindow(p, effectiveMs, durationMs);
  } else if (template === 'browser_card') {
    drawBrowserCard(p, effectiveMs, durationMs);
  } else if (template === 'social_toast') {
    drawSocialToast(p, effectiveMs, durationMs);
  } else if (template === 'claim_autopsy') {
    drawClaimAutopsy(p, effectiveMs, durationMs);
  } else if (template === 'document_forensics') {
    drawDocumentForensics(p, effectiveMs, durationMs);
  } else if (template === 'chat_thread') {
    drawChatThread(p, effectiveMs, durationMs);
  } else if (template === 'causal_chain') {
    drawCausalChain(p, effectiveMs, durationMs);
  } else if (template === 'fork_path') {
    drawForkPath(p, effectiveMs, durationMs);
  } else if (template === 'evidence_board') {
    drawEvidenceBoard(p, effectiveMs, durationMs);
  } else if (template === 'system_map') {
    drawSystemMap(p, effectiveMs, durationMs);
  } else if (template === 'layer_peel') {
    drawLayerPeel(p, effectiveMs, durationMs);
  } else if (template === 'loop_cycle') {
    drawLoopCycle(p, effectiveMs, durationMs);
  } else if (template === 'before_after_wipe') {
    drawBeforeAfterWipe(p, effectiveMs, durationMs);
  } else if (template === 'custom_scene') {
    drawCustomScene(p, effectiveMs, durationMs);
  } else if (template === 'broll_placeholder') {
    drawBrollPlaceholder(p, effectiveMs, durationMs);
  }

  ctx.restore();

  // Optional Hatch Wipe overlay — V3.7: supported globally across ALL templates (used by act_blocks theme transitions & custom_scene, alpha-safe)
  const wipeMode = String(p.hatchWipe || 'none').trim().toLowerCase();
  if (wipeMode && wipeMode !== 'none') {
    const customWipeDur = Number(p.hatchWipeDurSec);
    const defaultWipeDur = template === 'custom_scene' ? Math.min(0.55, durSec * 0.32) : 0.28;
    const wipeWindow = Number.isFinite(customWipeDur) && customWipeDur > 0.05
      ? Math.min(0.6, customWipeDur, durSec * 0.4)
      : Math.min(defaultWipeDur, durSec * 0.35);
    if ((wipeMode === 'in' || wipeMode === 'both') && tSec < wipeWindow) {
      drawHatchWipe(ctx, rc, clamp01(tSec / Math.max(0.05, wipeWindow)), {
        direction: 'in',
        width: WIDTH,
        height: HEIGHT,
        theme: getThemePalette(p),
        transparent: isTransparent,
        accentColor: p.accentColor || '',
        seed: _activeSceneSeed + 901,
      });
    }
    if ((wipeMode === 'out' || wipeMode === 'both') && tSec > durSec - wipeWindow) {
      drawHatchWipe(ctx, rc, clamp01((tSec - (durSec - wipeWindow)) / Math.max(0.05, wipeWindow)), {
        direction: 'out',
        width: WIDTH,
        height: HEIGHT,
        theme: getThemePalette(p),
        transparent: isTransparent,
        accentColor: p.accentColor || '',
        seed: _activeSceneSeed + 941,
      });
    }
  }

  // Optional MVP 2D Sheep Mascot Overlay (anchored cleanly in screen-space corner, alpha-safe)
  drawMascotOverlay(p, currentMs, durationMs);

  // Optional Base Track Progress Strip (4px bottom bar, never drawn on transparent ProRes / Chroma clips)
  drawProgressStrip(p, tSec, isTransparent, isChroma);

  if (!isChroma) {
    const grainOpacity = Number.isFinite(Number(p.filmGrainOpacity))
      ? Number(p.filmGrainOpacity)
      : 0.045;
    drawFilmGrain(currentMs, grainOpacity, isTransparent);
  }
};

/**
 * Template 29: custom_scene (Isolated Plug-in Gate for Hand-Drawn Illustrative Scenes — V3.5)
 * Props: { sceneId, caption, hatchWipe: 'none'|'in'|'out'|'both', accentColor, theme, lang }
 * Never crashes the render worker on missing/failing sceneId — renders a clean editorial fallback card.
 */
function drawCustomSceneFallback(props, th, reasonText = '') {
  const cardW = 1120;
  const cardH = 380;
  const cardX = (WIDTH - cardW) / 2;
  const cardY = (HEIGHT - cardH) / 2;
  const caption = cleanDisplayText(props.caption || '');
  const isTr = isTurkishProps(props);

  ctx.save();
  drawEditorialCardSurface(cardX, cardY, cardW, cardH, 24, th, {
    borderColor: th.accent,
    accentVariant: 'amber',
    borderWidth: 2.0,
  });
  ctx.fillStyle = th.accent;
  ctx.font = fontSpec('mono', 20, 600);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isTr ? 'ÖZEL İLLÜSTRASYON SAHNESİ' : 'CUSTOM ILLUSTRATION SCENE', WIDTH / 2, cardY + 96);

  const mainTxt = caption || (isTr ? 'Sahne önizlemesi hazır değil' : 'Scene preset unavailable');
  const fs = fitFontSize(mainTxt, cardW - 140, 48, 28, 700, 'display');
  ctx.font = fontSpec('display', fs, 700);
  ctx.fillStyle = th.text;
  ctx.fillText(mainTxt, WIDTH / 2, cardY + 196);

  if (reasonText) {
    ctx.font = fontSpec('mono', 18, 500);
    ctx.fillStyle = th.muted;
    ctx.fillText(cleanDisplayText(reasonText).slice(0, 72), WIDTH / 2, cardY + 292);
  }
  ctx.restore();
}

function hasRequiredCustomSceneData(sceneId, props = {}) {
  const p = props && typeof props === 'object' ? props : {};
  const hasStr = (v) => typeof v === 'string' && v.trim().length > 0;
  const hasArr = (v, min = 1) => Array.isArray(v) && v.length >= min;
  if (sceneId === 'redacted_dossier') return hasArr(p.lines, 2);
  if (sceneId === 'pros_cons_matrix') return hasArr(p.leftItems, 1) && hasArr(p.rightItems, 1);
  if (sceneId === 'contract_clause_zoom') return hasStr(p.focusLine) || hasStr(p.caption);
  if (sceneId === 'telegram_job_scam') return hasStr(p.offerTitle) || hasArr(p.offerLines, 1);
  if (sceneId === 'money_layering_web') return (hasStr(p.sourceLabel) || hasStr(p.sourceAmount)) && hasArr(p.midNodes, 2);
  if (sceneId === 'case_file_explosion') return hasStr(p.originTitle) || hasStr(p.lawCode) || Number(p.fileCount) >= 2;
  if (sceneId === 'triangle_scam_diagram') return hasStr(p.topLabel) || hasStr(p.leftLabel) || hasStr(p.rightLabel);
  if (sceneId === 'hidden_cost_stack') return hasArr(p.layers, 2);
  if (sceneId === 'cloud_pipeline') return hasArr(p.stages, 3);
  if (sceneId === 'trust_badge_illusion') return hasArr(p.signals, 2) || hasStr(p.url);
  if (sceneId === 'browser_address_bar') return hasStr(p.fakeUrl) || hasStr(p.realUrl);
  if (sceneId === 'threshold_scale') return hasStr(p.smallValue) || hasStr(p.largeValue);
  if (sceneId === 'iceberg_hidden_layers') return hasStr(p.surfaceLabel || p.tagLeft) && (hasArr(p.hiddenLayers, 2) || hasStr(p.tagRight));
  // V4.4 Pack D universal infographics
  if (sceneId === 'cause_effect_chain') return (hasArr(p.steps, 2) || (Boolean(p.step1) && Boolean(p.step2)));
  if (sceneId === 'myth_vs_fact_split') return hasStr(p.mythTitle) || hasStr(p.factTitle) || hasArr(p.mythPoints, 1) || hasArr(p.factPoints, 1);
  if (sceneId === 'consequence_cascade') return Boolean(p.trigger || p.triggerTitle) && hasArr(p.effects, 2);
  if (sceneId === 'spotlight_dossier_profile') return (hasStr(p.centerTitle) || hasStr(p.title)) && hasArr(p.signals, 2);
  if (sceneId === 'funnel_breakdown') return hasArr(p.stages, 2);
  if (sceneId === 'risk_multiplier_bars') return hasArr(p.bars, 2);
  if (sceneId === 'decision_fork') return hasStr(p.situation) || (hasStr(p.wrongTitle) && hasStr(p.rightTitle));
  if (sceneId === 'entity_network_radar') return Boolean(p.hub || p.hubTitle) && hasArr(p.nodes, 2);
  // V4.5 Pack E high-impact universal infographics
  if (sceneId === 'timeline_horizontal_steps') return hasArr(p.steps, 2);
  if (sceneId === 'checklist_shield_rules') return hasArr(p.rules, 1);
  if (sceneId === 'versus_balance_scale') return hasStr(p.lightLabel || p.lightValue) && hasStr(p.heavyLabel || p.heavyValue);
  if (sceneId === 'percentage_donut_gauge') return Number(String(p.percent ?? '').replace(/[^\d.]/g, '')) > 0 || hasStr(p.centerLabel);
  if (sceneId === 'bank_ledger_freeze') return hasArr(p.rows, 2);
  if (sceneId === 'legal_article_card') return hasStr(p.code) || hasStr(p.penalty) || hasStr(p.summary);
  if (sceneId === 'psych_trigger_meter') return hasArr(p.triggers, 2);
  if (sceneId === 'before_after_state') return hasStr(p.beforeTitle) || hasStr(p.afterTitle);
  if (sceneId === 'alert_radar_pulse') return hasStr(p.exposedTarget);
  if (sceneId === 'stat_trio_strip') return hasArr(p.stats, 2);
  if (sceneId === 'chain_weakest_link') return hasArr(p.links, 2);
  if (sceneId === 'quote_verdict_spotlight') return hasStr(p.quote);
  if (sceneId === 'evidence_timeline_grid') return hasArr(p.events, 2);
  if (sceneId === 'cost_vs_penalty_bars') return hasStr(p.gainLabel) || hasStr(p.costLabel);
  if (sceneId === 'pressure_funnel_card') return hasArr(p.steps, 2);
  if (sceneId === 'shadow_actor_hierarchy') return hasStr(p.topActor) || hasStr(p.bottomTarget);
  if (sceneId === 'warning_rule_callout') return hasStr(p.headline);
  return true;
}

function drawCustomScene(props, currentMs, durationMs) {
  const th = getThemePalette(props);
  const tSec = Math.max(0, currentMs / 1000);
  const durSec = Math.max(0.4, durationMs / 1000);
  const sceneId = String(props.sceneId || 'sms_phishing_hook').trim();
  const sceneDef = getCustomScene(sceneId);

  if (!sceneDef) {
    if (props.fallbackText || props.caption || props.title) {
      drawKineticBeat({ ...props, text: props.fallbackText || props.caption || props.title }, currentMs, durationMs);
      return;
    }
    drawCustomSceneFallback(props, th, `Preset not found: ${sceneId}`);
    return;
  }

  // V4.3 Dumb-Drawer Safe Fallback: if a structured scene is flagged strict OR missing its required content
  // while carrying real spoken fallbackText, fall back cleanly to word-synced kinetic_beat (zero fabricated text!).
  if ((props.requireGroundedData === true || props.fallbackText) && !hasRequiredCustomSceneData(sceneId, props)) {
    drawKineticBeat(
      { ...props, text: props.fallbackText || props.caption || props.title || '' },
      currentMs,
      durationMs
    );
    return;
  }

  const fx = { drawHatchWipe, drawAmbientGlow, drawMicroLife };
  const helpers = {
    FONTS,
    fontSpec,
    fitFontSize,
    drawOnDrawable,
    boilSeed,
    clamp01,
    lerp,
    enterBlock,
    popEmphasis,
    drawStroke,
    cleanDisplayText,
    formatNumbersInText,
    computeProgressiveLineAlpha,
    ui: realisticUiKit,
    showBackgroundGrid: Boolean(props.showBackgroundGrid === true),
    showTopBadges: Boolean(props.showTopBadges === true),
    showInfographicCaption: Boolean(props.showInfographicCaption === true),
    sceneWords: Array.isArray(props._sceneWords) ? props._sceneWords : [],
    seed: _activeSceneSeed,
    isTr: isTurkishProps(props),
    WIDTH,
    HEIGHT,
  };

  try {
    ctx.save();
    sceneDef.draw(ctx, rc, fx, props, tSec, durSec, th, helpers);
    ctx.restore();
  } catch (err) {
    ctx.restore();
    drawCustomSceneFallback(props, th, err?.message || `Render error in ${sceneId}`);
  }
}

window.__v33Helpers = {
  cleanDisplayText,
  splitDisplayTokens,
  clipTextAtWord,
  formatLocaleNumber,
  formatMetricNumber,
  formatNumbersInText,
  measureEditorialLine: (line, font = fontSpec('body', 72, 800)) => {
    ctx.font = font;
    return measureEditorialLine(ctx, line);
  },
  findHighlightSpanInLine: (line, target, font = fontSpec('body', 72, 800)) => {
    ctx.font = font;
    return findHighlightSpanInLine(ctx, line, target);
  },
  findContiguousHighlightSpans: (lines, target, font = fontSpec('display', 64, 700)) => {
    ctx.font = font;
    return findContiguousHighlightSpans(ctx, lines, target);
  },
  localizeLabel,
};

window.__V2_GRAPHICS_READY__ = true;
