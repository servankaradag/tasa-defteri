const WIDTH = 1920;
const HEIGHT = 1080;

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

const canvas = document.getElementById('stage16x9');
const ctx = canvas.getContext('2d');

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * clamp01(t);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));

/**
 * Spring overshoot easing (gentle lively bounce for cards, icons & badges).
 */
function easeOutBack(t, overshoot = 1.45) {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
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

// ============================================================================
// ROUGH.JS HAND-DRAWN EMPHASIS (Circles, Arrows, Underlines)
// ============================================================================

function drawRoughCircle(cx, cy, w, h, opts = {}) {
  const progress = clamp01(opts.progress ?? 1);
  if (progress <= 0.01) return;

  const color = opts.color || COLORS.danger;
  const strokeWidth = opts.strokeWidth || 5.5;
  const seed = opts.seed || 42;
  const rx = w / 2;
  const ry = h / 2;
  const pad = 42;

  ctx.save();
  // Animated radial wipe clip so the hand-drawn ellipse draws around the number smoothly
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  const startAng = -Math.PI * 0.72;
  const sweepAng = Math.PI * 2 * easeOutCubic(progress);
  ctx.arc(cx, cy, Math.hypot(rx + pad, ry + pad), startAng, startAng + sweepAng);
  ctx.closePath();
  ctx.clip();

  ctx.shadowColor = color === COLORS.danger ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255, 170, 0, 0.35)';
  ctx.shadowBlur = 12;

  if (rc) {
    rc.ellipse(cx, cy, w, h, {
      stroke: color,
      strokeWidth,
      roughness: 1.9,
      bowing: 1.8,
      seed,
    });
  } else {
    ctx.strokeStyle = color;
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

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawEditorialBackdrop(accentColor = COLORS.amber, zoomScale = 1.0) {
  ctx.save();
  if (zoomScale !== 1.0) {
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.scale(zoomScale, zoomScale);
    ctx.translate(-WIDTH / 2, -HEIGHT / 2);
  }

  const grad = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 60, WIDTH / 2, HEIGHT / 2, 1180);
  grad.addColorStop(0, COLORS.bgCenter);
  grad.addColorStop(1, COLORS.bgOuter);
  ctx.fillStyle = grad;
  ctx.fillRect(-100, -100, WIDTH + 200, HEIGHT + 200);

  // Subtle architectural grid
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  const step = 60;
  ctx.beginPath();
  for (let x = -120; x < WIDTH + 120; x += step) {
    ctx.moveTo(x + 0.5, -120);
    ctx.lineTo(x + 0.5, HEIGHT + 120);
  }
  for (let y = -120; y < HEIGHT + 120; y += step) {
    ctx.moveTo(-120, y + 0.5);
    ctx.lineTo(WIDTH + 120, y + 0.5);
  }
  ctx.stroke();

  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.45, 40, WIDTH / 2, HEIGHT * 0.45, 560);
  glow.addColorStop(
    0,
    accentColor === COLORS.danger ? 'rgba(239, 68, 68, 0.14)' : 'rgba(255, 170, 0, 0.13)'
  );
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-100, -100, WIDTH + 200, HEIGHT + 200);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, WIDTH - 96, HEIGHT - 96);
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
  ctx.font = `800 ${Math.round(r * 0.24)}px 'Plus Jakarta Sans', sans-serif`;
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
  ctx.font = `italic 800 ${Math.round(ry * 0.88)}px Georgia, serif`;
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

/**
 * Helper: wraps text into lines fitting maxWidth.
 */
function wrapTextLines(text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Helper: draws an organic yellow highlighter marker stroke with slanted edges.
 */
function drawHighlighterStroke(x, y, w, h, progress, color = 'rgba(255, 224, 51, 0.68)') {
  const p = easeOutCubic(clamp01(progress));
  if (p <= 0.01) return;
  const curW = Math.max(8, w * p);
  const skew = 8;

  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 4 + skew, y - 3);
  ctx.lineTo(x + curW + 6, y - 1);
  ctx.lineTo(x + curW + 4 - skew, y + h + 4);
  ctx.lineTo(x - 6, y + h + 2);
  ctx.closePath();
  ctx.fill();

  // Soft secondary marker pass for authentic felt-tip richness
  ctx.fillStyle = 'rgba(255, 208, 0, 0.24)';
  ctx.beginPath();
  ctx.moveTo(x + 2 + skew * 0.5, y + 3);
  ctx.lineTo(x + curW + 2, y + 4);
  ctx.lineTo(x + curW - skew * 0.5, y + h + 1);
  ctx.lineTo(x - 2, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Template 1: rolling_counter (Zero-Text International Mode + Spring Entrance + Rough.js Emphasis)
 */
function drawRollingCounter(props, currentMs, durationMs) {
  const accent = props.accentColor || COLORS.amber;
  const introAlpha = easeOutCubic(clamp01(currentMs / 340));
  const badgeSpring = easeOutBack(clamp01(currentMs / 500), 1.55);
  const numSpring = easeOutBack(clamp01((currentMs - 60) / 560), 1.35);
  const spinDurMs =
    Number(props.countDurationMs) || Math.min(3200, Math.max(900, durationMs * 0.75));
  const countProgress = easeOutExpo(clamp01(currentMs / spinDurMs));
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 240);

  const fromVal = Number(props.fromValue ?? props.startValue ?? 0) || 0;
  const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
  const currentVal = Math.round(lerp(fromVal, toVal, countProgress));
  const useCommas = props.format !== 'plain';
  const formatted =
    (props.prefix || '') +
    (useCommas ? currentVal.toLocaleString('en-US') : String(currentVal)) +
    (props.suffix || '');

  ctx.save();
  ctx.globalAlpha = introAlpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top minimal badge ("2026" in zero-text mode, or eyebrow if provided) with spring pop
  const topBadge = (props.topBadge || props.yearBadge || props.eyebrow || '').toLocaleUpperCase('tr-TR');
  if (topBadge) {
    ctx.save();
    ctx.font = "800 32px 'Plus Jakarta Sans', sans-serif";
    const pillW = Math.max(150, ctx.measureText(topBadge).width + 64);
    const pillCy = 265 + (1 - badgeSpring) * 26;
    const pillScale = 0.84 + 0.16 * badgeSpring;

    ctx.translate(WIDTH / 2, pillCy);
    ctx.scale(pillScale, pillScale);
    drawRoundedRect(-pillW / 2, -30, pillW, 60, 999);
    ctx.fillStyle = 'rgba(255, 170, 0, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 170, 0, 0.50)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillText(topBadge, 0, 1);
    ctx.restore();
  }

  // Hero rolling number (32,000,000) with subtle spring lift
  const numY = 470 + (1 - numSpring) * 28;
  const numScale = 0.9 + 0.1 * numSpring;
  ctx.save();
  ctx.translate(WIDTH / 2, numY);
  ctx.scale(numScale, numScale);
  ctx.shadowColor = 'rgba(255, 170, 0, 0.38)';
  ctx.shadowBlur = 32 + pulse * 8;
  ctx.fillStyle = accent;
  ctx.font = "800 164px 'Plus Jakarta Sans', sans-serif";
  const numWidth = ctx.measureText(formatted).width;
  ctx.fillText(formatted, 0, 0);
  ctx.shadowBlur = 0;
  ctx.restore();

  // Optional Rough.js hand-drawn circle / arrow around the hero number
  const roughCfg =
    props.roughEmphasis ||
    (props.handDrawnCircle && props.handDrawnArrow
      ? { type: 'both' }
      : props.handDrawnCircle
        ? { type: 'circle' }
        : props.handDrawnArrow
          ? { type: 'arrow' }
          : null);
  if (roughCfg) {
    drawRoughEmphasis(
      roughCfg,
      { cx: WIDTH / 2, cy: numY - 4, w: Math.max(420, numWidth + 135), h: 215 },
      currentMs,
      Math.min(spinDurMs * 0.72, durationMs * 0.55)
    );
  }

  // Animated progress accent bar
  const barW = 760;
  const barX = (WIDTH - barW) / 2;
  const barY = 595;
  drawRoundedRect(barX, barY, barW, 8, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fill();
  drawRoundedRect(barX, barY, Math.max(14, barW * countProgress), 8, 4);
  ctx.fillStyle = accent;
  ctx.fill();

  // Bottom universal Car + Red Alert vector icon (zero-text mode) with spring bounce
  if (props.icon === 'car_alert' || (!props.subtitle && props.zeroText !== false)) {
    const iconT = clamp01((currentMs - 220) / 560);
    const iconAlpha = easeOutCubic(iconT);
    const iconSpring = easeOutBack(iconT, 1.75);
    if (iconAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = introAlpha * iconAlpha;
      const iconScale = 1.25 * (0.72 + 0.28 * iconSpring);
      drawCarAlertIcon(WIDTH / 2, 770 + (1 - iconSpring) * 28, iconScale, pulse);
      ctx.restore();
    }
  } else if (props.subtitle) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 34px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(props.subtitle, WIDTH / 2, 710);
  }

  ctx.restore();
}

/**
 * Template 2: bar_chart (Animated vertical columns + Spring Pop + Rough.js Emphasis)
 */
function drawBarChart(props, currentMs, durationMs) {
  const bars = Array.isArray(props.bars) ? props.bars : [];
  const intro = easeOutCubic(clamp01(currentMs / 400));

  ctx.save();
  ctx.globalAlpha = intro;

  if (props.title) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.text;
    ctx.font = "800 54px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(props.title, WIDTH / 2, 165);
    drawRoundedRect(WIDTH / 2 - 70, 212, 140, 5, 3);
    ctx.fillStyle = COLORS.amber;
    ctx.fill();
  }

  const chartLeft = 250;
  const chartRight = WIDTH - 250;
  const chartTop = 310;
  const chartBottom = 830;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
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

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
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
      const delayMs = 200 + idx * 170;
      const growDur = Math.max(680, durationMs * 0.42);
      const rawT = clamp01((currentMs - delayMs) / growDur);
      const springP = easeOutBack(rawT, 1.15);
      const valueP = easeOutCubic(rawT);
      const targetH = ((Number(bar.value) || 0) / maxVal) * chartH;
      const h = Math.max(4, targetH * springP);
      const x = chartLeft + slotW * idx + (slotW - barW) / 2;
      const y = chartBottom - h;
      const isHighlight = Boolean(bar.highlight);

      ctx.save();
      if (isHighlight) {
        ctx.shadowColor = 'rgba(255, 170, 0, 0.40)';
        ctx.shadowBlur = 28;
      }
      drawRoundedRect(x, y, barW, h, [14, 14, 0, 0]);
      ctx.fillStyle = isHighlight ? COLORS.amber : '#3A3F4B';
      ctx.fill();
      ctx.restore();

      const valText = `${(Number(bar.value) * valueP).toFixed(1)}%`;
      ctx.fillStyle = isHighlight ? COLORS.amber : COLORS.text;
      ctx.font = "800 38px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText(valText, x + barW / 2, y - 34);

      if (bar.roughEmphasis || (isHighlight && props.roughEmphasis)) {
        drawRoughEmphasis(
          bar.roughEmphasis || props.roughEmphasis,
          { cx: x + barW / 2, cy: y - 34, w: 170, h: 78 },
          currentMs,
          delayMs + growDur * 0.72
        );
      }

      ctx.fillStyle = isHighlight ? COLORS.text : COLORS.muted;
      ctx.font = "700 30px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(bar.label || '', x + barW / 2, chartBottom + 54);
    });
  }

  ctx.restore();
}

/**
 * Template 3: brand_vs / brand_comparison (Staggered Beat Split-Screen + Real Logos + Rough.js Emphasis)
 */
function drawBrandComparison(props, currentMs, durationMs) {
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
    ctx.fillStyle = COLORS.text;
    ctx.font = "800 50px 'Plus Jakarta Sans', sans-serif";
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
    const accent = side.color || COLORS.muted;
    const accentUp = accent.toUpperCase();
    const isWarm = accentUp === '#FFAA00' || accentUp === '#E5A93C' || accentUp === '#D93829';
    const cx = x + (1 - cardSpring) * 64 * slideDir;
    const sc = 0.9 + 0.1 * cardSpring;

    ctx.save();
    ctx.globalAlpha = easeOutCubic(alphaT);
    ctx.translate(cx + cardW / 2, cardY + cardH / 2);
    ctx.scale(sc, sc);
    ctx.translate(-(cx + cardW / 2), -(cardY + cardH / 2));

    drawRoundedRect(cx, cardY, cardW, cardH, 24);
    ctx.fillStyle = COLORS.surface;
    ctx.fill();
    ctx.lineWidth = isWarm ? 3 : 2;
    ctx.strokeStyle = isWarm ? accent : COLORS.border;
    ctx.stroke();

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
      ctx.fillStyle = COLORS.text;
      ctx.font = "800 44px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(side.brand || '', cx + 42, cardY + 115);

      if (rawMetricLbl && !isDummyLbl) {
        ctx.fillStyle = COLORS.muted;
        ctx.font = "700 25px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(rawMetricLbl.toLocaleUpperCase('tr-TR'), cx + 42, cardY + 215);
      }

      if (isWarm) {
        ctx.shadowColor = accentUp === '#D93829' ? 'rgba(217, 56, 41, 0.36)' : 'rgba(229, 169, 60, 0.34)';
        ctx.shadowBlur = 24;
      }
      ctx.fillStyle = isWarm ? accent : COLORS.text;
      ctx.font = "800 104px 'Plus Jakarta Sans', sans-serif";
      const metricW = ctx.measureText(rawMetricVal).width;
      ctx.fillText(rawMetricVal, cx + 42, cardY + 332);
      ctx.shadowBlur = 0;

      if (side.roughEmphasis) {
        drawRoughEmphasis(
          side.roughEmphasis,
          { cx: cx + 42 + metricW / 2, cy: cardY + 330, w: Math.max(200, metricW + 84), h: 138 },
          currentMs,
          roughDelayMs
        );
      }

      const trackW = cardW - 84;
      const trackY = cardY + 485;
      drawRoundedRect(cx + 42, trackY, trackW, 24, 12);
      ctx.fillStyle = 'rgba(242, 239, 233, 0.08)';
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
        // Sleek circular monogram emblem when no local brand logo asset exists
        ctx.save();
        ctx.beginPath();
        ctx.arc(midX, cardY + 195, 76, 0, Math.PI * 2);
        ctx.fillStyle = isWarm ? 'rgba(229, 169, 60, 0.10)' : 'rgba(242, 239, 233, 0.06)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = COLORS.paper;
        ctx.font = "800 58px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(String(side.brand || '?').slice(0, 2).toUpperCase(), midX, cardY + 198);
        ctx.restore();
      }

      // Clean Bold Brand Name
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.paper;
      ctx.font = "800 56px 'Plus Jakarta Sans', sans-serif";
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

      // Subtle editorial separator
      ctx.fillStyle = 'rgba(242, 239, 233, 0.10)';
      ctx.fillRect(cx + 88, cardY + 422, cardW - 176, 2);

      // Universal Vector Icon in lower third
      if (slideDir < 0) {
        drawCarAlertIcon(midX, cardY + 516, 0.78, pulse);
      } else {
        drawCheckEngineIcon(midX, cardY + 516, 92, pulse);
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
    ctx.fillStyle = COLORS.bgOuter;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COLORS.amber;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.amber;
    ctx.font = "800 30px 'Plus Jakarta Sans', sans-serif";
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
  const alphaIn = easeOutCubic(clamp01(currentMs / 280));
  const cardSpring = easeOutBack(clamp01(currentMs / 580), 1.45);
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const subtleDrift = lerp(1.0, Number(props.subtleZoomTo) || 1.035, progress);

  const angleDeg = Number.isFinite(Number(props.angleDeg)) ? Number(props.angleDeg) : -1.6;
  const angleRad = ((angleDeg + (1 - cardSpring) * -3.5) * Math.PI) / 180;

  const hasImage = Boolean(props.image && loadedImages.get(props.image));
  const cardW = Number(props.cardWidth) || 1260;
  const cardH = Number(props.cardHeight) || (hasImage ? 780 : 660);
  const cardX = -cardW / 2;
  const cardY = -cardH / 2;

  const hlDelay = Number(props.highlightDelayMs ?? 620);
  const hlDur = Number(props.highlightDurationMs ?? 680);
  const hlProgress = clamp01((currentMs - hlDelay) / hlDur);
  const hlColor = props.highlightColor || 'rgba(255, 224, 51, 0.72)';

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

  // Masthead row: source + date + optional badge
  const sourceLabel = (props.source || 'DOCUMENT · ARCHIVE').toLocaleUpperCase('tr-TR');
  const dateLabel = (props.date || '2026').toLocaleUpperCase('tr-TR');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#52525B';
  ctx.font = "800 22px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(sourceLabel, cardX + 64, cardY + 96);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#71717A';
  ctx.font = "700 21px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(dateLabel, cardX + cardW - 64, cardY + 96);

  if (props.badge) {
    const badgeTxt = String(props.badge).toLocaleUpperCase('tr-TR');
    ctx.font = "800 18px 'Plus Jakarta Sans', sans-serif";
    const bw = ctx.measureText(badgeTxt).width + 26;
    const bx = cardX + cardW - 64 - ctx.measureText(dateLabel).width - bw - 22;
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
  const headline = String(props.headline || props.title || '').trim();
  const highlightTarget = String(props.highlightText || '').trim();
  const maxTextW = cardW - 128;

  if (headline) {
    const fontSize = hasImage ? 44 : 58;
    const lineHeight = hasImage ? 58 : 76;
    ctx.font = `800 ${fontSize}px 'Plus Jakarta Sans', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = wrapTextLines(headline, maxTextW);
    const hlTargetLower = highlightTarget.toLocaleLowerCase('tr-TR');
    const explicitLineIdx =
      Number.isInteger(props.highlightLine) ? props.highlightLine : null;

    // Pass 1: Draw yellow highlighter UNDER the black ink so ink stays razor-sharp
    lines.forEach((line, idx) => {
      const ly = cursorY + idx * lineHeight;
      const lineLower = line.toLocaleLowerCase('tr-TR');
      let matchStart = -1;
      let matchLen = 0;

      if (hlTargetLower && lineLower.includes(hlTargetLower)) {
        matchStart = lineLower.indexOf(hlTargetLower);
        matchLen = hlTargetLower.length;
      } else if (explicitLineIdx === idx) {
        matchStart = 0;
        matchLen = line.length;
      } else if (!hlTargetLower && explicitLineIdx === null && idx === lines.length - 1) {
        matchStart = 0;
        matchLen = line.length;
      }

      if (matchStart >= 0 && matchLen > 0) {
        const prefixW = ctx.measureText(line.slice(0, matchStart)).width;
        const segmentW = ctx.measureText(line.slice(matchStart, matchStart + matchLen)).width;
        const hx = cardX + 64 + prefixW;
        const hy = ly + fontSize * 0.14;
        const hh = fontSize * 0.94;
        drawHighlighterStroke(hx, hy, segmentW, hh, hlProgress, hlColor);
        emphasisBox = {
          cx: hx + segmentW / 2,
          cy: hy + hh / 2,
          w: segmentW + 58,
          h: hh + 42,
        };
      }
    });

    // Pass 2: Draw sharp dark ink headline text
    ctx.fillStyle = '#141518';
    lines.forEach((line, idx) => {
      ctx.fillText(line, cardX + 64, cursorY + idx * lineHeight);
    });

    cursorY += lines.length * lineHeight + 26;
  }

  // Optional excerpt / body copy
  const excerpt = String(props.excerpt || props.body || '').trim();
  if (excerpt) {
    ctx.font = "500 28px 'Plus Jakarta Sans', sans-serif";
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const bodyLines = wrapTextLines(excerpt, maxTextW).slice(0, 4);
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, cardX + 64, cursorY + idx * 42);
    });
  }

  ctx.restore(); // end paper clip

  // Subtle paper outline
  drawRoundedRect(cardX, cardY, cardW, cardH, 14);
  ctx.strokeStyle = 'rgba(20, 21, 24, 0.16)';
  ctx.lineWidth = 2;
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

  // Optional rough.js red ink circle or arrow over the highlighted text
  if (props.roughEmphasis && emphasisBox) {
    drawRoughEmphasis(props.roughEmphasis, emphasisBox, currentMs, hlDelay + hlDur * 0.65);
  }

  ctx.restore();
}

/**
 * Template 7: timeline_strip (Automotive Documentary Horizontal Timeline)
 * Left-to-right animated timeline track (e.g. 2018 -> 2022 -> 2026) with subtle horizontal
 * documentary camera pan, staggered beat nodes, and critical year brick-red warning + rough.js circle.
 */
function drawTimelineStrip(props, currentMs, durationMs) {
  const defaultNodes = [
    { year: '2018', value: '8.2M', label: 'BASELINE', critical: false },
    { year: '2022', value: '14.5M', label: 'ESCALATION', critical: false },
    { year: '2026', value: '32.0M', label: 'CRISIS PEAK', critical: true },
  ];
  const nodes = Array.isArray(props.nodes) && props.nodes.length >= 2 ? props.nodes : defaultNodes;
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const pulse = 0.5 + 0.5 * Math.sin(currentMs / 210);

  // Documentary horizontal camera pan left -> right (+ subtle zoom handled globally)
  const panX = lerp(34, -34, easeOutCubic(progress));

  const titleAlpha = easeOutCubic(clamp01(currentMs / 320));
  const trackLeft = 240;
  const trackRight = WIDTH - 240;
  const trackY = 560;
  const trackSpan = trackRight - trackLeft;
  const lineDurMs = Math.min(2400, Math.max(1100, durationMs * 0.55));
  const lineProgress = easeOutCubic(clamp01((currentMs - 140) / lineDurMs));

  ctx.save();
  ctx.translate(panX, 0);

  // Optional clean minimal top header / year span pill
  const headerText = String(props.title || `${nodes[0].year} — ${nodes[nodes.length - 1].year}`).trim();
  if (headerText) {
    ctx.save();
    ctx.globalAlpha = titleAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "800 32px 'Plus Jakarta Sans', sans-serif";
    const pillW = Math.max(220, ctx.measureText(headerText).width + 72);
    drawRoundedRect(WIDTH / 2 - pillW / 2, 138, pillW, 60, 999);
    ctx.fillStyle = 'rgba(229, 169, 60, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.amber;
    ctx.fillText(headerText.toLocaleUpperCase('tr-TR'), WIDTH / 2, 169);
    ctx.restore();
  }

  // Base inactive guide rail
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 239, 233, 0.14)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(trackLeft, trackY);
  ctx.lineTo(trackRight, trackY);
  ctx.stroke();

  // Animated editorial progress rail (amber -> brick-red toward critical node)
  const activeEndX = trackLeft + trackSpan * lineProgress;
  const railGrad = ctx.createLinearGradient(trackLeft, trackY, trackRight, trackY);
  railGrad.addColorStop(0, COLORS.amber);
  railGrad.addColorStop(0.68, COLORS.amber);
  railGrad.addColorStop(1, COLORS.danger);
  ctx.strokeStyle = railGrad;
  ctx.lineWidth = 8;
  ctx.shadowColor = 'rgba(229, 169, 60, 0.35)';
  ctx.shadowBlur = 16;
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

    const isCrit = Boolean(node.critical);
    const nodeColor = isCrit ? COLORS.danger : COLORS.amber;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Glowing halo on critical node
    if (isCrit) {
      const halo = ctx.createRadialGradient(nx, trackY, 12, nx, trackY, 130 + pulse * 16);
      halo.addColorStop(0, `rgba(217, 56, 41, ${0.32 + pulse * 0.14})`);
      halo.addColorStop(1, 'rgba(217, 56, 41, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(nx, trackY, 146, 0, Math.PI * 2);
      ctx.fill();
    }

    // Node ring on timeline axis
    const dotR = (isCrit ? 22 : 16) * (0.4 + 0.6 * pop);
    ctx.beginPath();
    ctx.arc(nx, trackY, dotR + 8, 0, Math.PI * 2);
    ctx.fillStyle = isCrit ? 'rgba(217, 56, 41, 0.22)' : 'rgba(229, 169, 60, 0.18)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, trackY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = nodeColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = COLORS.paper;
    ctx.stroke();

    // Critical warning triangle badge above critical year
    if (isCrit) {
      drawWarningTriangleIcon(nx, trackY - 240 + (1 - pop) * 20, 74 * (0.8 + 0.2 * pop), pulse, false);
    }

    // Year label above node
    const yearY = trackY - 118 + (1 - pop) * 26;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isCrit ? COLORS.dangerBright : COLORS.paper;
    ctx.font = `800 ${isCrit ? 82 : 66}px 'Plus Jakarta Sans', sans-serif`;
    if (isCrit) {
      ctx.shadowColor = 'rgba(217, 56, 41, 0.48)';
      ctx.shadowBlur = 24;
    }
    const yearStr = String(node.year || '');
    const yearW = ctx.measureText(yearStr).width;
    ctx.fillText(yearStr, nx, yearY);
    ctx.shadowBlur = 0;

    // Metric card below node
    const cardW = Math.min(340, Math.max(240, stepX * 0.72));
    const cardH = node.label ? 156 : 112;
    const cardY = trackY + 72 + (1 - pop) * 32;

    ctx.save();
    ctx.translate(nx, cardY + cardH / 2);
    ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);
    ctx.translate(-nx, -(cardY + cardH / 2));

    drawRoundedRect(nx - cardW / 2, cardY, cardW, cardH, 18);
    ctx.fillStyle = isCrit ? 'rgba(34, 15, 17, 0.94)' : 'rgba(23, 25, 30, 0.92)';
    ctx.fill();
    ctx.lineWidth = isCrit ? 3 : 2;
    ctx.strokeStyle = isCrit ? COLORS.danger : 'rgba(242, 239, 233, 0.14)';
    ctx.stroke();

    ctx.fillStyle = isCrit ? COLORS.paper : COLORS.amber;
    ctx.font = `800 ${isCrit ? 52 : 44}px 'Plus Jakarta Sans', sans-serif`;
    ctx.fillText(String(node.value || ''), nx, cardY + (node.label ? 58 : cardH / 2));

    if (node.label) {
      ctx.fillStyle = isCrit ? '#FCA5A5' : COLORS.muted;
      ctx.font = "700 21px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(String(node.label).toLocaleUpperCase('tr-TR'), nx, cardY + 114);
    }
    ctx.restore();

    // Rough.js hand-drawn brick-red circle (+ optional arrow) around critical year!
    if (isCrit && props.roughEmphasis !== false) {
      const roughCfg =
        typeof props.roughEmphasis === 'object' && props.roughEmphasis
          ? props.roughEmphasis
          : { type: 'circle', color: COLORS.danger, arrowFrom: 'top_left' };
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
 * Deterministic 16:9 frame renderer invoked by graphics-renderer.js for each frame.
 */
window.renderGraphic = function renderGraphic(template, props, currentMs, durationMs) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  const p = props || {};
  const isChroma = Boolean(p.chromaGreen || p.backgroundMode === 'chroma_green');
  const isTransparent = !isChroma && Boolean(p.transparent || p.backgroundMode === 'capcut_overlay');
  const progress = clamp01(currentMs / Math.max(1, durationMs));
  const motionP = p.seamlessLoop ? 0.5 - 0.5 * Math.cos(progress * Math.PI * 2) : progress;

  if (isChroma) {
    ctx.fillStyle = COLORS.chromaGreen;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  } else if (!isTransparent) {
    const bgZoom = lerp(1.0, p.seamlessLoop ? 1.03 : 1.05, motionP);
    drawEditorialBackdrop(p.accentColor || COLORS.amber, bgZoom);
  }

  // Crisp MrBeast-style hard cut (no fade-to-black tail unless explicitly requested)
  const exitFadeMs = Number(p.exitFadeMs) || 0;
  const remaining = durationMs - currentMs;
  const exitAlpha = exitFadeMs > 0 && remaining < exitFadeMs ? clamp01(remaining / exitFadeMs) : 1;

  // Eliminate dead frames: universal gentle slow cinematic zoom (100% -> 104%) & subtle drift
  const skipGlobalZoom = template === 'brand_alert_cards' || template === 'brand_alert_trio';
  const cineZoom = skipGlobalZoom ? 1.0 : lerp(1.0, Number(p.cameraZoomTo) || 1.04, motionP);
  const cineDriftY = skipGlobalZoom ? 0 : lerp(6, -6, motionP);

  ctx.save();
  ctx.globalAlpha = exitAlpha;
  if (cineZoom !== 1.0 || cineDriftY !== 0) {
    ctx.translate(WIDTH / 2, HEIGHT / 2 + cineDriftY);
    ctx.scale(cineZoom, cineZoom);
    ctx.translate(-WIDTH / 2, -HEIGHT / 2);
  }

  if (template === 'rolling_counter') {
    drawRollingCounter(p, currentMs, durationMs);
  } else if (template === 'bar_chart') {
    drawBarChart(p, currentMs, durationMs);
  } else if (template === 'brand_comparison' || template === 'brand_vs') {
    drawBrandComparison(p, currentMs, durationMs);
  } else if (template === 'brand_alert_cards' || template === 'brand_alert_trio') {
    drawBrandAlertCards(p, currentMs, durationMs);
  } else if (template === 'park_outside_hazard' || template === 'warning_banner') {
    drawParkOutsideHazard(p, currentMs, durationMs);
  } else if (template === 'headline_card' || template === 'evidence_card') {
    drawHeadlineCard(p, currentMs, durationMs);
  } else if (template === 'timeline_strip') {
    drawTimelineStrip(p, currentMs, durationMs);
  } else if (template === 'broll_placeholder') {
    drawBrollPlaceholder(p, currentMs, durationMs);
  }

  ctx.restore();

  // 24 FPS matte film grain (4.5%):
  // - Full mode: full frame editorial texture
  // - Transparent mode: source-atop (strictly inside drawn pixels, leaving background pure alpha 0!)
  // - Chroma mode: disabled so CapCut chroma key cuts #00FF00 with zero noise artifacts
  if (!isChroma) {
    const grainOpacity = Number.isFinite(Number(p.filmGrainOpacity))
      ? Number(p.filmGrainOpacity)
      : 0.045;
    drawFilmGrain(currentMs, grainOpacity, isTransparent);
  }
};

window.__V2_GRAPHICS_READY__ = true;
