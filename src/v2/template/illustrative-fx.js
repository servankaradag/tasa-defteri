/**
 * Illustrative FX Helpers (V3.5 — 100% Deterministic, Zero Math.random())
 * Shared Canvas + Rough.js effects for custom hand-drawn story & documentary scenes:
 *   1. drawHatchWipe(ctx, rc, progress, opts)
 *   2. drawAmbientGlow(ctx, x, y, radius, color, intensity, t, opts)
 *   3. drawMicroLife(ctx, rc, kind, bounds, t, seed, opts)
 */

import { clamp01, lerp, drawOnDrawable, boilSeed } from './motion-physics.js';

/** Deterministic pseudo-random in [0, 1) from (seed, index). Never uses Math.random(). */
export function seededRand(seed, index = 0) {
  const x = Math.sin((Number(seed) || 1) * 127.1 + (Number(index) || 0) * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hexToRgb(hex, fallback = { r: 229, g: 169, b: 60 }) {
  const s = String(hex || '').trim().replace(/^#/, '');
  if (s.length === 3) {
    const r = parseInt(s[0] + s[0], 16);
    const g = parseInt(s[1] + s[1], 16);
    const b = parseInt(s[2] + s[2], 16);
    if (!Number.isNaN(r)) return { r, g, b };
  }
  if (s.length === 6) {
    const r = parseInt(s.slice(0, 2), 16);
    const g = parseInt(s.slice(2, 4), 16);
    const b = parseInt(s.slice(4, 6), 16);
    if (!Number.isNaN(r)) return { r, g, b };
  }
  return fallback;
}

function rgbaStr(rgb, a) {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${clamp01(a).toFixed(4)})`;
}

/**
 * 1. drawHatchWipe(ctx, rc, progress, opts)
 * Diagonal cross-hatched hand-drawn pencil transition:
 * - direction: 'in' (reveals scene as progress 0 -> 1) | 'out' (covers scene as progress 0 -> 1)
 * - Safe in both dark_slate and newsprint themes, and alpha-safe in ProRes transparent mode.
 */
export function drawHatchWipe(ctx, rc, progress, opts = {}) {
  const p = clamp01(progress);
  const direction = opts.direction === 'out' ? 'out' : 'in';
  const width = Number(opts.width) || 1920;
  const height = Number(opts.height) || 1080;
  const transparent = Boolean(opts.transparent);
  const isLight = Boolean(opts.theme?.isLight);
  const seed = Number(opts.seed) || 42;

  // Coverage amount: 'in' starts covered (1) -> opens to 0; 'out' starts 0 -> covers to 1
  const ease = direction === 'in' ? 1 - Math.pow(1 - p, 1.45) : Math.pow(p, 1.55);
  const coverage = direction === 'in' ? 1 - ease : ease;
  if (coverage <= 0.004) return;

  const bgFill = opts.bgColor || (isLight ? '#ECE7DC' : '#121316');
  const strokePrimary = opts.color || (isLight ? 'rgba(28, 30, 36, 0.72)' : 'rgba(242, 239, 233, 0.74)');
  const strokeAccent = opts.accentColor || (isLight ? 'rgba(196, 129, 18, 0.65)' : 'rgba(229, 169, 60, 0.68)');

  ctx.save();

  // In transparent ProRes mode, clip inside safe inner area so outer corners stay [0,0,0,0]
  if (transparent) {
    ctx.beginPath();
    ctx.rect(140, 100, width - 280, height - 200);
    ctx.clip();
  }

  // Diagonal sweep front across screen diagonal (top-left -> bottom-right)
  const diagSpan = width + height;
  const front = direction === 'in' ? lerp(-180, diagSpan + 180, ease) : lerp(diagSpan + 180, -180, ease);

  // Soft opaque diagonal veil (opaque Base Track / full MP4 only)
  if (!transparent) {
    ctx.save();
    ctx.beginPath();
    if (direction === 'in') {
      // Cover the region ahead of the opening diagonal front
      ctx.moveTo(front, 0);
      ctx.lineTo(width + 200, 0);
      ctx.lineTo(width + 200, height + 200);
      ctx.lineTo(front - height, height + 200);
      ctx.closePath();
    } else {
      // Cover the region behind the closing diagonal front
      ctx.moveTo(front, 0);
      ctx.lineTo(width + 200, 0);
      ctx.lineTo(width + 200, height + 200);
      ctx.lineTo(front - height, height + 200);
      ctx.closePath();
    }
    ctx.fillStyle = bgFill;
    ctx.globalAlpha = clamp01(coverage * 1.15);
    ctx.fill();
    ctx.restore();
  }

  // Hand-drawn cross-hatch pencil strokes dancing along the diagonal band
  const bandHalf = 290;
  const step = 44;
  const strokeAlpha = Math.sin(clamp01(coverage) * Math.PI * 0.85) * 0.92;
  const startCoord = Math.max(-220, front - bandHalf);
  const endCoord = Math.min(diagSpan + 220, front + bandHalf);

  if (strokeAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = strokeAlpha;
    ctx.lineCap = 'round';

    let idx = 0;
    for (let d = startCoord; d <= endCoord; d += step) {
      const distNorm = clamp01(1 - Math.abs(d - front) / bandHalf);
      if (distNorm <= 0.04) {
        idx++;
        continue;
      }
      const jitter = (seededRand(seed, idx) - 0.5) * 26;
      const lenRatio = 0.45 + 0.55 * distNorm;
      const cx = (d - height * 0.5) + jitter;
      const cy = height * 0.5 + (seededRand(seed + 7, idx) - 0.5) * 180;
      const halfSpan = (height * 0.58) * lenRatio;

      // Primary 45-deg diagonal stroke
      const x1 = cx + halfSpan * 0.85;
      const y1 = cy - halfSpan * 0.85;
      const x2 = cx - halfSpan * 0.85;
      const y2 = cy + halfSpan * 0.85;

      const useAccent = idx % 5 === 0;
      const sCol = useAccent ? strokeAccent : strokePrimary;
      const sW = useAccent ? 3.2 : 2.2 + seededRand(seed + 13, idx) * 1.8;

      if (rc) {
        const lineD = rc.generator.line(x1, y1, x2, y2, {
          stroke: sCol,
          strokeWidth: sW,
          roughness: 1.45,
          bowing: 1.2,
          seed: seed + idx * 11,
        });
        drawOnDrawable(ctx, rc, lineD, clamp01(distNorm * 1.35), {
          stroke: sCol,
          strokeWidth: sW,
          alpha: strokeAlpha * distNorm,
        });
      } else {
        ctx.strokeStyle = sCol;
        ctx.lineWidth = sW;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Secondary counter-hatch stroke on every 2nd line for authentic cross-hatch pencil feel
      if (idx % 2 === 0 && distNorm > 0.25) {
        const crossHalf = 95 * distNorm;
        const bx1 = cx - crossHalf;
        const by1 = cy - crossHalf * 0.55;
        const bx2 = cx + crossHalf;
        const by2 = cy + crossHalf * 0.55;
        ctx.strokeStyle = strokePrimary;
        ctx.globalAlpha = strokeAlpha * distNorm * 0.48;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(bx1, by1);
        ctx.lineTo(bx2, by2);
        ctx.stroke();
      }
      idx++;
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 2. drawAmbientGlow(ctx, x, y, radius, color, intensity, t, opts)
 * Breathing warm radial light pool + optional volumetric light rays (lantern, beacon, alert hook).
 */
export function drawAmbientGlow(ctx, x, y, radius, color = '#E5A93C', intensity = 0.65, t = 0, opts = {}) {
  const rgb = hexToRgb(color);
  const phase = Number(opts.phase) || 0;
  const breath = 0.88 + 0.12 * Math.sin(t * 2.4 + phase);
  const r = Math.max(24, Number(radius) || 200) * (0.96 + 0.05 * Math.sin(t * 1.7 + phase));
  const peak = clamp01((Number(intensity) || 0.6) * breath);

  ctx.save();

  // Optional soft volumetric rays
  const rayCount = Number(opts.rays) || 0;
  if (rayCount > 0) {
    const rotOffset = Math.sin(t * 0.55 + phase) * 0.08;
    const spread = Number(opts.raySpread) || 0.14;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2 + rotOffset;
      const rayPulse = 0.55 + 0.45 * Math.sin(t * 1.9 + i * 1.7);
      const rayLen = r * (0.85 + 0.25 * rayPulse);
      const grad = ctx.createRadialGradient(x, y, r * 0.06, x, y, rayLen);
      grad.addColorStop(0, rgbaStr(rgb, peak * 0.34 * rayPulse));
      grad.addColorStop(0.65, rgbaStr(rgb, peak * 0.10 * rayPulse));
      grad.addColorStop(1, rgbaStr(rgb, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, rayLen, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Smooth multi-stop radial ambient pool
  const glow = ctx.createRadialGradient(x, y, 4, x, y, r);
  glow.addColorStop(0, rgbaStr(rgb, peak * 0.68));
  glow.addColorStop(0.28, rgbaStr(rgb, peak * 0.34));
  glow.addColorStop(0.62, rgbaStr(rgb, peak * 0.11));
  glow.addColorStop(1, rgbaStr(rgb, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Warm inner core spark
  const core = ctx.createRadialGradient(x, y, 0, x, y, r * 0.18);
  core.addColorStop(0, `rgba(255, 250, 232, ${(peak * 0.72).toFixed(4)})`);
  core.addColorStop(1, rgbaStr(rgb, 0));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * 3. drawMicroLife(ctx, rc, kind, bounds, t, seed, opts)
 * 4 deterministic ambient micro-animations to keep calm scenes breathing:
 * - 'steam'         : gently rising curved vapor wisps
 * - 'ripple'        : 3 expanding hand-drawn concentric rings (heartbeat / alert)
 * - 'particles'     : slowly drifting sparks / 4-point stars / mini heart doodles
 * - 'growing_roots' : branching hand-drawn roots/vines extending smoothly downward/outward
 */
export function drawMicroLife(ctx, rc, kind, bounds = {}, t = 0, seed = 42, opts = {}) {
  const bx = Number(bounds.x) || 0;
  const by = Number(bounds.y) || 0;
  const bw = Math.max(20, Number(bounds.w) || 240);
  const bh = Math.max(20, Number(bounds.h) || 240);
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const color = opts.color || '#E5A93C';
  const alphaMult = Number.isFinite(Number(opts.alpha)) ? clamp01(Number(opts.alpha)) : 1;

  ctx.save();

  if (kind === 'steam') {
    const count = Number(opts.count) || 3;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const phase = (t * 0.42 + i / count + seededRand(seed, i) * 0.25) % 1;
      const baseX = bx + bw * (0.28 + (i / Math.max(1, count - 1)) * 0.44);
      const riseY = by + bh - phase * bh * 0.85;
      const wispH = bh * 0.36;
      const sway = Math.sin(t * 2.1 + i * 2.3) * 14;
      const alpha = Math.sin(phase * Math.PI) * 0.58 * alphaMult;
      if (alpha <= 0.02) continue;

      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseX, riseY);
      ctx.bezierCurveTo(
        baseX - 16 + sway,
        riseY - wispH * 0.35,
        baseX + 18 - sway,
        riseY - wispH * 0.72,
        baseX + sway * 0.6,
        riseY - wispH
      );
      ctx.stroke();
    }
  } else if (kind === 'ripple') {
    const ringCount = Number(opts.count) || 3;
    const maxR = Math.min(bw, bh) * 0.5;
    for (let i = 0; i < ringCount; i++) {
      const phase = (t * 0.68 + i / ringCount) % 1;
      const r = lerp(maxR * 0.16, maxR, easeOutQuad(phase));
      const alpha = Math.pow(1 - phase, 1.55) * 0.85 * alphaMult;
      if (alpha <= 0.02) continue;
      const sw = lerp(3.4, 1.4, phase);
      if (rc) {
        const ell = rc.generator.ellipse(cx, cy, r * 2, r * 2, {
          stroke: color,
          strokeWidth: sw,
          roughness: 1.25,
          seed: boilSeed(seed + 31 + i * 19, t, 8),
        });
        drawOnDrawable(ctx, rc, ell, 1, { stroke: color, strokeWidth: sw, alpha });
      } else {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = sw;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (kind === 'particles') {
    const count = Number(opts.count) || 9;
    const shape = opts.shape || 'mixed'; // 'star' | 'heart' | 'dot' | 'mixed'
    for (let i = 0; i < count; i++) {
      const r1 = seededRand(seed, i * 3 + 1);
      const r2 = seededRand(seed, i * 3 + 2);
      const r3 = seededRand(seed, i * 3 + 3);
      const drift = (t * (0.08 + r3 * 0.07) + r2) % 1;
      const px = bx + bw * (0.08 + r1 * 0.84) + Math.sin(t * (1.2 + r3) + i * 1.9) * 18;
      const py = by + bh * (0.92 - drift * 0.84);
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (2.2 + r1 * 2.0) + i * 2.1));
      const edgeFade = Math.sin(drift * Math.PI);
      const alpha = twinkle * edgeFade * 0.82 * alphaMult;
      if (alpha <= 0.02) continue;
      const sz = 5 + r3 * 7;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.rotate(Math.sin(t * 0.9 + i) * 0.28);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';

      const kindIdx = shape === 'mixed' ? i % 3 : shape === 'star' ? 0 : shape === 'heart' ? 1 : 2;
      if (kindIdx === 0) {
        // 4-point hand-drawn sparkle star
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(0, sz);
        ctx.moveTo(-sz * 0.85, 0);
        ctx.lineTo(sz * 0.85, 0);
        ctx.stroke();
      } else if (kindIdx === 1) {
        // Minimal editorial heart doodle
        const hs = sz * 0.78;
        ctx.beginPath();
        ctx.moveTo(0, hs * 0.85);
        ctx.bezierCurveTo(-hs * 1.3, hs * 0.1, -hs * 1.1, -hs * 0.95, 0, -hs * 0.25);
        ctx.bezierCurveTo(hs * 1.1, -hs * 0.95, hs * 1.3, hs * 0.1, 0, hs * 0.85);
        ctx.stroke();
      } else {
        // Warm floating ember dot
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (kind === 'growing_roots') {
    const growP = clamp01(opts.progress !== undefined ? Number(opts.progress) : clamp01(t / 1.8));
    if (growP <= 0.01) {
      ctx.restore();
      return;
    }
    const originX = bx + bw * 0.5;
    const originY = by;
    const secondaryColor = opts.secondaryColor || color;

    // 5 deterministic branching root polylines spreading down & outward from foot base
    const branches = [
      // Left sweeping main root
      {
        delay: 0.0,
        weight: 3.4,
        pts: [
          [originX - 18, originY],
          [originX - bw * 0.16, originY + bh * 0.34],
          [originX - bw * 0.34, originY + bh * 0.62],
          [originX - bw * 0.46, originY + bh * 0.92],
        ],
      },
      // Center-left deep root
      {
        delay: 0.08,
        weight: 3.0,
        pts: [
          [originX - 6, originY],
          [originX - bw * 0.08, originY + bh * 0.42],
          [originX - bw * 0.15, originY + bh * 0.78],
          [originX - bw * 0.22, originY + bh * 0.98],
        ],
      },
      // Center anchor taproot
      {
        delay: 0.04,
        weight: 3.8,
        pts: [
          [originX, originY],
          [originX + 6, originY + bh * 0.36],
          [originX - 8, originY + bh * 0.70],
          [originX + 4, originY + bh * 1.0],
        ],
      },
      // Center-right deep root
      {
        delay: 0.10,
        weight: 3.0,
        pts: [
          [originX + 8, originY],
          [originX + bw * 0.10, originY + bh * 0.40],
          [originX + bw * 0.18, originY + bh * 0.76],
          [originX + bw * 0.26, originY + bh * 0.96],
        ],
      },
      // Right sweeping main root
      {
        delay: 0.02,
        weight: 3.4,
        pts: [
          [originX + 18, originY],
          [originX + bw * 0.18, originY + bh * 0.32],
          [originX + bw * 0.35, originY + bh * 0.64],
          [originX + bw * 0.48, originY + bh * 0.90],
        ],
      },
      // Secondary lateral tendrils
      {
        delay: 0.32,
        weight: 2.0,
        sub: true,
        pts: [
          [originX - bw * 0.16, originY + bh * 0.34],
          [originX - bw * 0.28, originY + bh * 0.44],
          [originX - bw * 0.39, originY + bh * 0.50],
        ],
      },
      {
        delay: 0.38,
        weight: 2.0,
        sub: true,
        pts: [
          [originX + bw * 0.18, originY + bh * 0.32],
          [originX + bw * 0.30, originY + bh * 0.42],
          [originX + bw * 0.42, originY + bh * 0.48],
        ],
      },
      {
        delay: 0.44,
        weight: 1.9,
        sub: true,
        pts: [
          [originX - bw * 0.08, originY + bh * 0.42],
          [originX - bw * 0.02, originY + bh * 0.58],
          [originX - bw * 0.10, originY + bh * 0.72],
        ],
      },
      {
        delay: 0.48,
        weight: 1.9,
        sub: true,
        pts: [
          [originX + bw * 0.10, originY + bh * 0.40],
          [originX + bw * 0.04, originY + bh * 0.56],
          [originX + bw * 0.14, originY + bh * 0.70],
        ],
      },
    ];

    branches.forEach((br, idx) => {
      const localP = clamp01((growP - br.delay) / Math.max(0.15, 1 - br.delay));
      if (localP <= 0.01) return;
      const strokeCol = br.sub ? secondaryColor : color;
      if (rc) {
        const d = rc.generator.curve(br.pts, {
          stroke: strokeCol,
          strokeWidth: br.weight,
          roughness: 1.35,
          bowing: 1.1,
          seed: seed + 200 + idx * 17,
        });
        drawOnDrawable(ctx, rc, d, localP, {
          stroke: strokeCol,
          strokeWidth: br.weight,
          alpha: (br.sub ? 0.78 : 0.94) * alphaMult,
        });
      } else {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = br.weight;
        ctx.globalAlpha = (br.sub ? 0.78 : 0.94) * alphaMult;
        ctx.beginPath();
        ctx.moveTo(br.pts[0][0], br.pts[0][1]);
        for (let k = 1; k < br.pts.length; k++) {
          ctx.lineTo(br.pts[k][0], br.pts[k][1]);
        }
        ctx.stroke();
      }
    });
  }

  ctx.restore();
}

function easeOutQuad(x) {
  const c = clamp01(x);
  return 1 - (1 - c) * (1 - c);
}
