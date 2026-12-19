/**
 * Deterministic, frame-accurate GSAP Motion Physics for V2 Editorial Engine.
 * - Zero requestAnimationFrame (pure function of exact frame timestamp `t` in seconds).
 * - Uses locally loaded `window.gsap.parseEase(...)` (no external CDN) with exact mathematical fallbacks.
 */

export function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

const easeCache = new Map();

function getGsap() {
  return typeof window !== 'undefined' && window.gsap ? window.gsap : null;
}

export function isGsapActive() {
  return Boolean(getGsap());
}

/**
 * Resolves a GSAP easing function by name (cached for zero per-frame allocation).
 */
export function resolveEase(name) {
  if (easeCache.has(name)) return easeCache.get(name);
  const g = getGsap();
  let fn = null;
  if (g && typeof g.parseEase === 'function') {
    try {
      fn = g.parseEase(name);
    } catch {
      fn = null;
    }
  }
  if (!fn) {
    // Deterministic pure-math fallbacks matching GSAP curves if run outside browser
    if (name.startsWith('power3.out')) {
      fn = (x) => 1 - Math.pow(1 - clamp01(x), 3);
    } else if (name.startsWith('power3.inOut')) {
      fn = (x) => {
        const t = clamp01(x);
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      };
    } else if (name.startsWith('power3.in')) {
      fn = (x) => {
        const t = clamp01(x);
        return t * t * t;
      };
    } else if (name.startsWith('power2.inOut')) {
      fn = (x) => {
        const t = clamp01(x);
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      };
    } else if (name.startsWith('power2.in')) {
      fn = (x) => {
        const t = clamp01(x);
        return t * t;
      };
    } else if (name.startsWith('power1.out')) {
      fn = (x) => 1 - Math.pow(1 - clamp01(x), 2);
    } else if (name.startsWith('expo.out')) {
      fn = (x) => {
        const t = clamp01(x);
        return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
      };
    } else if (name.startsWith('back.out')) {
      const m = name.match(/\(([\d.]+)\)/);
      const s = m ? Number(m[1]) : 1.4;
      fn = (x) => {
        const t = clamp01(x);
        const c3 = s + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
      };
    } else {
      fn = (x) => clamp01(x);
    }
  }
  easeCache.set(name, fn);
  return fn;
}

/**
 * Smooth upward slide + opacity entry using GSAP `power3.out`.
 * @param {number} t Current scene time in seconds
 * @param {number} delay Entry delay in seconds
 * @param {number} dur Entry duration in seconds
 * @param {number} distance Upward travel distance in px
 */
export function enterBlock(t, delay = 0, dur = 0.42, distance = 28) {
  const raw = clamp01((t - delay) / Math.max(0.001, dur));
  const p = resolveEase('power3.out')(raw);
  return {
    raw,
    p,
    alpha: clamp01(p),
    y: lerp(distance, 0, p),
    scale: lerp(0.96, 1, p),
  };
}

/**
 * Springy emphasis pop using GSAP `back.out(1.4)` for badges, counters, and icons.
 */
export function popEmphasis(t, delay = 0, dur = 0.48, overshoot = 1.4) {
  const raw = clamp01((t - delay) / Math.max(0.001, dur));
  const easeName = `back.out(${overshoot})`;
  const p = resolveEase(easeName)(raw);
  const alpha = resolveEase('power3.out')(clamp01(raw * 1.45));
  return {
    raw,
    p,
    alpha: clamp01(alpha),
    scale: lerp(0.82, 1.0, p),
  };
}

/**
 * Smooth editorial stroke / path reveal using GSAP `power2.inOut`.
 */
export function drawStroke(t, delay = 0, dur = 0.55) {
  const raw = clamp01((t - delay) / Math.max(0.001, dur));
  return clamp01(resolveEase('power2.inOut')(raw));
}

/**
 * Deterministic staggered progression for lists, bars, code lines, timeline nodes, and toasts.
 */
export function staggerProgress(t, index = 0, baseDelay = 0.14, step = 0.16, dur = 0.42, distance = 28) {
  const delay = baseDelay + Math.max(0, index) * step;
  const block = enterBlock(t, delay, dur, distance);
  const pop = popEmphasis(t, delay, Math.max(0.32, dur * 1.1), 1.35);
  return {
    delay,
    raw: block.raw,
    p: block.p,
    alpha: block.alpha,
    y: block.y,
    pop: pop.p,
    scale: pop.scale,
  };
}

/**
 * Soft exit fade + subtle settle during the final ~0.28s of a scene using GSAP `power2.in`.
 * Eliminates harsh hard-cut feel while keeping Full Visual transitions crisp and clean.
 */
export function exitFade(t, duration, exitWindow = 0.24) {
  if (!Number.isFinite(duration) || duration <= exitWindow * 2.4) {
    return { alpha: 1, scale: 1, y: 0 };
  }
  const remaining = duration - t;
  if (remaining >= exitWindow) {
    return { alpha: 1, scale: 1, y: 0 };
  }
  const exitRaw = clamp01((exitWindow - Math.max(0, remaining)) / Math.max(0.001, exitWindow));
  const eased = resolveEase('power2.in')(exitRaw);
  // Floor alpha at 0.36 so final frame NEVER flashes a blank empty grid before the cut!
  return {
    alpha: clamp01(lerp(1.0, 0.36, eased)),
    scale: lerp(1.0, 0.985, eased),
    y: lerp(0, -6, eased),
  };
}

/**
 * Gentle decelerating documentary camera curve (blends subtle power1.out with steady drift
 * so camera motion starts alive and eases softly without stalling).
 */
export function cinematicCameraEase(progress) {
  const p = clamp01(progress);
  const smooth = resolveEase('power1.out')(p);
  return lerp(p, smooth, 0.45);
}

/**
 * Deterministic 32-bit FNV-1a integer seed from scene identity string so Rough.js strokes
 * and hachure fills never jitter randomly across 24/30/60 FPS renders.
 */
export function computeDeterministicSeed(input, offset = 0) {
  const str = String(input || 'tasa_defteri_v2');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((Math.abs(hash) + Math.abs(Math.floor(offset))) % 999983) + 1;
}

/**
 * Subtle classic 6 FPS hand-drawn boil seed strictly for accent circles/underlines (never for axes/boxes).
 */
export function getAccentBoilSeed(baseSeed, currentMs, boilFps = 6) {
  const step = Math.floor(Math.max(0, currentMs) / (1000 / Math.max(1, boilFps)));
  return baseSeed + (step % 3) * 17;
}

/**
 * Selective 8 FPS organic hand-drawn "boil" seed for high-energy editorial accents
 * (red circles, underlines, arrows, highlight strokes — never structural frames or axes).
 */
export function boilSeed(baseSeed, tSec, fps = 8) {
  const base = Number.isFinite(Number(baseSeed)) ? Math.floor(Number(baseSeed)) : 41;
  const safeFps = Math.max(1, Number(fps) || 8);
  const step = Math.floor(Math.max(0, Number(tSec) || 0) * safeFps) % 3;
  return base + step;
}

/**
 * Deterministic ambient micro-drift ("living world breath") so even hold frames never look frozen.
 * Pure function of (seed, tSec) — 100% worker-isolated with zero parallel overhead.
 */
export function ambientMicroDrift(seed, tSec, { transparent = false } = {}) {
  const s = Number.isFinite(Number(seed)) ? Math.abs(Number(seed)) : 42;
  const t = Math.max(0, Number(tSec) || 0);
  const phaseA = (s % 97) * 0.13;
  const phaseB = (s % 53) * 0.21;
  const amp = transparent ? 1.4 : 2.5;
  const breathAmp = transparent ? 0.006 : 0.0125;
  return {
    dx: Math.sin(t * 0.85 + phaseA) * amp,
    dy: Math.cos(t * 0.68 + phaseB) * amp,
    scale: 1.0 + breathAmp * (1 - Math.cos(t * 0.55 + phaseA * 0.5)),
  };
}

function normalizeMatchWord(w) {
  return String(w || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/^[^a-z0-9çğıöşü$%]+|[^a-z0-9çğıöşü$%]+$/gi, '')
    .trim();
}

/**
 * Resolves a word-locked entrance beat time (in seconds) using scene-local Whisper words `[{ w, t }]`.
 * Starts 0.08s (80ms) early when matched so visual beats land right on the spoken accent.
 * Falls back cleanly to `fallbackRatio * duration` when Whisper words are absent or unmatched.
 */
export function resolveBeatTime(scene, atWord, fallbackRatio = 0.2, duration = 4) {
  const safeDur = Math.max(0.2, Number(duration) || 4);
  const fallback = clamp01(fallbackRatio) * safeDur;
  const targetRaw = String(atWord || '').trim();
  if (!targetRaw) return fallback;

  const words = Array.isArray(scene)
    ? scene
    : Array.isArray(scene?.words)
      ? scene.words
      : Array.isArray(scene?._sceneWords)
        ? scene._sceneWords
        : [];
  if (words.length === 0) return fallback;

  const targetTokens = targetRaw
    .split(/\s+/)
    .map(normalizeMatchWord)
    .filter(Boolean);
  if (targetTokens.length === 0) return fallback;

  const primary = targetTokens[0];
  for (let i = 0; i < words.length; i++) {
    const item = words[i];
    const wNorm = normalizeMatchWord(item?.w ?? item?.word ?? '');
    if (!wNorm) continue;
    const isMatch =
      wNorm === primary ||
      (primary.length >= 4 && (wNorm.startsWith(primary) || primary.startsWith(wNorm)));
    if (isMatch) {
      const rawT = Number(item?.t ?? item?.start);
      if (Number.isFinite(rawT)) {
        return Math.max(0, Math.min(Math.max(0.05, safeDur - 0.12), rawT - 0.08));
      }
    }
  }

  return fallback;
}

const _svgPathLenCache = new Map();
let _hiddenMeasurePathEl = null;

function measureSvgPathLength(d) {
  const key = String(d || '');
  if (!key) return 0;
  if (_svgPathLenCache.has(key)) return _svgPathLenCache.get(key);

  let len = 0;
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    try {
      if (!_hiddenMeasurePathEl) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.style.position = 'fixed';
        svg.style.width = '0';
        svg.style.height = '0';
        svg.style.opacity = '0';
        svg.style.pointerEvents = 'none';
        const pEl = document.createElementNS(svgNS, 'path');
        svg.appendChild(pEl);
        if (document.body) {
          document.body.appendChild(svg);
        }
        _hiddenMeasurePathEl = pEl;
      }
      _hiddenMeasurePathEl.setAttribute('d', key);
      const measured = _hiddenMeasurePathEl.getTotalLength();
      if (Number.isFinite(measured) && measured > 0) len = measured;
    } catch {
      len = 0;
    }
  }
  if (len <= 0) {
    // Pure-math conservative fallback length estimation when DOM SVG is unavailable
    len = Math.max(60, key.length * 4);
  }
  if (_svgPathLenCache.size > 4000) {
    _svgPathLenCache.clear();
  }
  _svgPathLenCache.set(key, len);
  return len;
}

/**
 * Progressive pen-stroke "draw-on" animation for any Rough.js drawable using cached SVG path lengths
 * and `Path2D` + `setLineDash` / `lineDashOffset`. Always resets lineDash after drawing.
 */
export function drawOnDrawable(ctx, rc, drawable, progress, style = {}) {
  if (!ctx || !rc || !drawable) return;
  const p = clamp01(progress);
  if (p <= 0.002) return;

  const gen = rc.generator || (typeof window !== 'undefined' && window.rough ? window.rough.generator() : null);
  if (!gen || typeof gen.toPaths !== 'function') {
    if (typeof rc.draw === 'function') rc.draw(drawable);
    return;
  }

  const pathInfos = gen.toPaths(drawable);
  if (!Array.isArray(pathInfos) || pathInfos.length === 0) return;

  const strokePaths = [];
  const fillPaths = [];
  for (let i = 0; i < pathInfos.length; i++) {
    const info = pathInfos[i];
    if (!info || !info.d) continue;
    const isStroke = info.stroke && info.stroke !== 'none';
    const isFill = info.fill && info.fill !== 'none';
    if (isFill && !isStroke) {
      fillPaths.push(info);
    } else {
      strokePaths.push({ info, len: measureSvgPathLength(info.d) });
    }
  }

  const totalLen = strokePaths.reduce((acc, s) => acc + s.len, 0) || 1;
  let remaining = totalLen * p;

  ctx.save();
  if (Number.isFinite(style.alpha)) {
    ctx.globalAlpha *= clamp01(style.alpha);
  }
  ctx.lineCap = style.lineCap || 'round';
  ctx.lineJoin = style.lineJoin || 'round';

  // Render subtle fills progressively once stroke begins
  if (fillPaths.length > 0 && p > 0.15) {
    const fillAlpha = clamp01((p - 0.15) / 0.65);
    ctx.save();
    ctx.globalAlpha *= fillAlpha;
    for (let i = 0; i < fillPaths.length; i++) {
      const f = fillPaths[i];
      ctx.fillStyle = style.fill || f.fill;
      ctx.fill(new Path2D(f.d));
    }
    ctx.restore();
  }

  // Render stroke paths sequentially with true dash-offset pen reveal
  for (let i = 0; i < strokePaths.length; i++) {
    if (remaining <= 0.01) break;
    const { info, len } = strokePaths[i];
    const localP = clamp01(remaining / Math.max(1, len));
    remaining -= len;

    const p2d = new Path2D(info.d);
    ctx.strokeStyle = style.stroke || info.stroke || '#D93829';
    ctx.lineWidth = Number(style.strokeWidth || info.strokeWidth || 2.5);
    if (localP >= 0.999) {
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    } else {
      ctx.setLineDash([len, len]);
      ctx.lineDashOffset = len * (1 - localP);
    }
    ctx.stroke(p2d);
  }

  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.restore();
}
