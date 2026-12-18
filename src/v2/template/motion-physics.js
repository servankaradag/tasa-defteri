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
