const WIDTH = 1080;
const HEIGHT = 1920;

const COLORS = {
  bgBase: '#131416',
  bgLampCenter: '#1C1E22',
  bgLampOuter: '#101113',
  gridLine: '#282A2E',
  spiralMark: '#33373D',
  chalk: '#EAEAEA',
  chalkSoft: 'rgba(234, 234, 234, 0.55)',
  chalkMuted: 'rgba(234, 234, 234, 0.25)',
  fillMask: '#16181B',
  silver: '#8A8F98',
  subtitlePassive: '#9CA3AF',
  amber: '#FFAA00',
  amberSoft: 'rgba(255, 170, 0, 0.14)',
  darkClosing: '#0A0A0B',
};

const ROUGHNESS = 1.6;
const BOWING = 1.2;
const STROKE_WIDTH = 4.5;

const chalkOpts = (overrides = {}) => ({
  roughness: ROUGHNESS,
  bowing: BOWING,
  stroke: COLORS.chalk,
  strokeWidth: STROKE_WIDTH,
  ...overrides,
});

const SCENE_LABELS = {
  giris: 'Giriş',
  zihinsel_yuk: 'Zihinsel Yük',
  bolunme: 'Bölünme',
  cozum: 'Çözüm',
  kapanis: 'Kapanış',
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * clamp01(t);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;

function normalizeToken(word) {
  return word.toLowerCase().replace(/[.,!?;:'"()…-]/g, '');
}

/**
 * Computes scene transition timestamps from alignment words (with safe fallback).
 */
function buildTimeline(words, outroMs = 3000) {
  if (!Array.isArray(words) || words.length === 0) {
    const speechEndMs = 25000;
    return {
      speechEndMs,
      totalDurationMs: speechEndMs + outroMs,
      scenes: [
        { id: 'giris', startMs: 0, endMs: 6000 },
        { id: 'zihinsel_yuk', startMs: 6000, endMs: 13000 },
        { id: 'bolunme', startMs: 13000, endMs: 20000 },
        { id: 'cozum', startMs: 20000, endMs: speechEndMs },
        { id: 'kapanis', startMs: speechEndMs, endMs: speechEndMs + outroMs },
      ],
    };
  }

  const speechEndMs = Math.ceil(words[words.length - 1].end * 1000);

  const findWordEndMs = (predicate) => {
    const idx = words.findIndex(predicate);
    if (idx === -1) return null;
    const nextStart = words[idx + 1]?.start;
    const currentEnd = words[idx].end;
    const boundarySec = nextStart ? (currentEnd + nextStart) / 2 : currentEnd;
    return Math.round(boundarySec * 1000);
  };

  const s1End =
    findWordEndMs((w) => normalizeToken(w.word) === 'yorgunsun') ??
    Math.round(speechEndMs * 0.24);

  const s2End =
    findWordEndMs((w) => normalizeToken(w.word) === 'yüklenir') ??
    Math.round(speechEndMs * 0.55);

  const s3End =
    findWordEndMs((w) => normalizeToken(w.word) === 'bırak') ??
    Math.round(speechEndMs * 0.79);

  const t1 = Math.max(1000, Math.min(s1End, speechEndMs - 3000));
  const t2 = Math.max(t1 + 1000, Math.min(s2End, speechEndMs - 2000));
  const t3 = Math.max(t2 + 1000, Math.min(s3End, speechEndMs - 1000));

  return {
    speechEndMs,
    totalDurationMs: speechEndMs + outroMs,
    scenes: [
      { id: 'giris', startMs: 0, endMs: t1 },
      { id: 'zihinsel_yuk', startMs: t1, endMs: t2 },
      { id: 'bolunme', startMs: t2, endMs: t3 },
      { id: 'cozum', startMs: t3, endMs: speechEndMs },
      { id: 'kapanis', startMs: speechEndMs, endMs: speechEndMs + outroMs },
    ],
  };
}

/**
 * Splits alignment words into balanced 3-5 word subtitle blocks (avoiding 1-2 word orphans).
 */
function buildSubtitleChunks(words, ctx) {
  if (!Array.isArray(words) || words.length === 0) return [];

  ctx.save();
  ctx.font = "700 56px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.letterSpacing = '-0.5px';

  const MAX_LINE_WIDTH = 860;

  // Step 1: Group into sentence/clause segments without splitting short clauses
  const sentences = [];
  let currentSentence = [];
  for (let i = 0; i < words.length; i++) {
    currentSentence.push(words[i]);
    if (/[.!?…]$/.test(words[i].word)) {
      sentences.push(currentSentence);
      currentSentence = [];
    }
  }
  if (currentSentence.length > 0) {
    sentences.push(currentSentence);
  }

  // Refine sentences by splitting on comma only when both sides have >= 3 words
  const segments = [];
  for (const sent of sentences) {
    let startIdx = 0;
    for (let i = 0; i < sent.length; i++) {
      const leftLen = i - startIdx + 1;
      const rightLen = sent.length - (i + 1);
      if (/[,;:]$/.test(sent[i].word) && leftLen >= 3 && rightLen >= 3) {
        segments.push(sent.slice(startIdx, i + 1));
        startIdx = i + 1;
      }
    }
    if (startIdx < sent.length) {
      segments.push(sent.slice(startIdx));
    }
  }

  // Step 2: Partition segments into balanced phrase blocks (splitting cleanly at conjunctions)
  const splitEvenly = (tokens) => {
    const len = tokens.length;
    if (len <= 5) return [tokens];
    const numChunks = Math.ceil(len / 4);
    const out = [];
    let offset = 0;
    for (let c = 0; c < numChunks; c++) {
      const remWords = len - offset;
      const remChunks = numChunks - c;
      const size = Math.ceil(remWords / remChunks);
      out.push(tokens.slice(offset, offset + size));
      offset += size;
    }
    return out;
  };

  const CONJUNCTIONS = new Set(['ve', 'ama', 'fakat', 'ancak', 'çünkü']);
  const wordBlocks = [];
  for (const seg of segments) {
    const n = seg.length;
    if (n <= 5) {
      wordBlocks.push(seg);
      continue;
    }

    const conjIdx = seg.findIndex((item, idx) => {
      const leftLen = idx;
      const rightLen = n - idx;
      return (
        idx >= 3 &&
        rightLen >= 3 &&
        rightLen <= 6 &&
        CONJUNCTIONS.has(normalizeToken(item.word))
      );
    });

    if (conjIdx !== -1) {
      const leftPart = seg.slice(0, conjIdx);
      const rightPart = seg.slice(conjIdx);
      wordBlocks.push(...splitEvenly(leftPart), rightPart);
    } else {
      wordBlocks.push(...splitEvenly(seg));
    }
  }

  // Step 3: Layout each 3-5 word block into 1 or 2 balanced visual lines
  const chunks = wordBlocks.map((block) => {
    const fullText = block.map((w) => w.word).join(' ');
    let lines;

    if (ctx.measureText(fullText).width <= MAX_LINE_WIDTH) {
      lines = [block];
    } else {
      const mid = Math.ceil(block.length / 2);
      const firstLine = block.slice(0, mid);
      const secondLine = block.slice(mid);
      const firstFits = ctx.measureText(firstLine.map((w) => w.word).join(' ')).width <= MAX_LINE_WIDTH;
      const secondFits = ctx.measureText(secondLine.map((w) => w.word).join(' ')).width <= MAX_LINE_WIDTH;

      if (firstFits && secondFits) {
        lines = [firstLine, secondLine];
      } else {
        lines = [];
        let cur = [];
        for (const item of block) {
          const cand = [...cur, item].map((w) => w.word).join(' ');
          if (cur.length > 0 && ctx.measureText(cand).width > MAX_LINE_WIDTH) {
            lines.push(cur);
            cur = [item];
          } else {
            cur.push(item);
          }
        }
        if (cur.length > 0) lines.push(cur);
      }
    }

    return {
      words: block,
      lines,
      startSec: block[0].start,
      endSec: block[block.length - 1].end,
    };
  });

  ctx.restore();
  return chunks;
}

/**
 * Pre-renders the dark night-lamp notebook background, subtle grid/chalk dust, and x=60 spiral holes.
 */
function createDarkNotebookBuffer() {
  const off = document.createElement('canvas');
  off.width = WIDTH;
  off.height = HEIGHT;
  const octx = off.getContext('2d');

  // Matte anthracite base (#131416)
  octx.fillStyle = COLORS.bgBase;
  octx.fillRect(0, 0, WIDTH, HEIGHT);

  // Soft night-lamp radial gradient centered at (540, 960): #1C1E22 -> #101113
  const lamp = octx.createRadialGradient(540, 960, 40, 540, 960, 1020);
  lamp.addColorStop(0, COLORS.bgLampCenter);
  lamp.addColorStop(1, COLORS.bgLampOuter);
  octx.fillStyle = lamp;
  octx.fillRect(0, 0, WIDTH, HEIGHT);

  // Fine dark notebook grid (#282A2E)
  const gridSpacing = 40;
  octx.save();
  octx.strokeStyle = COLORS.gridLine;
  octx.globalAlpha = 0.28;
  octx.lineWidth = 1;
  octx.beginPath();
  for (let x = gridSpacing; x < WIDTH; x += gridSpacing) {
    octx.moveTo(x + 0.5, 0);
    octx.lineTo(x + 0.5, HEIGHT);
  }
  for (let y = gridSpacing; y < HEIGHT; y += gridSpacing) {
    octx.moveTo(0, y + 0.5);
    octx.lineTo(WIDTH, y + 0.5);
  }
  octx.stroke();
  octx.restore();

  // Very faint chalk/graphite dust (~3% opacity)
  let seed = 771123;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 4200; i++) {
    const x = rand() * WIDTH;
    const y = rand() * HEIGHT;
    const size = rand() * 1.6 + 0.4;
    const light = rand() > 0.4;
    octx.fillStyle = light
      ? `rgba(234, 234, 234, ${0.015 + rand() * 0.02})`
      : `rgba(0, 0, 0, ${0.04 + rand() * 0.05})`;
    octx.fillRect(x, y, size, size);
  }

  // Left-edge vertical spiral holes & subtle stitch marks at x = 60 (#33373D)
  octx.save();
  octx.strokeStyle = COLORS.spiralMark;
  octx.fillStyle = '#0B0C0E';
  octx.lineWidth = 2.2;

  for (let y = 76; y <= HEIGHT - 76; y += 54) {
    // Punched spiral eyelet
    octx.beginPath();
    octx.arc(60, y, 7, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Small horizontal notebook binding stitch mark extending left
    octx.beginPath();
    octx.moveTo(26, y);
    octx.lineTo(52, y);
    octx.stroke();
  }

  // Subtle vertical spine fold line beside spiral
  octx.globalAlpha = 0.45;
  octx.lineWidth = 1.5;
  octx.beginPath();
  octx.moveTo(86, 0);
  octx.lineTo(86, HEIGHT);
  octx.stroke();
  octx.restore();

  return off;
}

/**
 * Draws a chalk-drawn messy scribble cloud overhead.
 */
function drawScribbleCloud(rc, cx, cy, scale, boilSeed, showTension = false) {
  const rx = 56 * scale;
  const ry = 32 * scale;

  for (let i = 0; i < 4; i++) {
    const pts = [];
    const loops = 7;
    for (let k = 0; k <= loops; k++) {
      const ang = (k / loops) * Math.PI * 2 + i * 0.85;
      const wobble = 0.72 + ((k * 37 + i * 19) % 10) * 0.055;
      pts.push([
        cx + Math.cos(ang) * rx * wobble + (i - 1.5) * 9 * scale,
        cy + Math.sin(ang) * ry * wobble + ((i % 2) - 0.5) * 7 * scale,
      ]);
    }
    rc.curve(
      pts,
      chalkOpts({
        stroke: i === 3 && showTension ? COLORS.amber : COLORS.chalk,
        strokeWidth: i === 3 && showTension ? 3.8 : 3.0,
        seed: boilSeed + 10 + i * 7,
      })
    );
  }
}

/**
 * Draws the reclining bed/couch and stick figure holding a smartphone (anatomy preserved).
 */
function drawRecliningFigureWithPhone(rc, ctx, tSec, boilSeed, opts = {}) {
  const { phoneScreenOn = true, bedY = 940 } = opts;

  // Floor / bed base line
  rc.line(
    180,
    bedY + 55,
    910,
    bedY + 55,
    chalkOpts({ stroke: COLORS.chalkSoft, strokeWidth: 3.0, seed: boilSeed + 1 })
  );

  // Low bed / couch frame
  rc.rectangle(
    250,
    bedY - 18,
    560,
    48,
    chalkOpts({
      fill: 'rgba(234, 234, 234, 0.08)',
      fillStyle: 'hachure',
      hachureGap: 14,
      seed: boilSeed + 2,
    })
  );

  // Headboard / backrest on left
  rc.rectangle(
    242,
    bedY - 125,
    28,
    155,
    chalkOpts({
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 3,
    })
  );

  // Bed legs
  rc.line(268, bedY + 30, 268, bedY + 55, chalkOpts({ seed: boilSeed + 4 }));
  rc.line(786, bedY + 30, 786, bedY + 55, chalkOpts({ seed: boilSeed + 5 }));

  // Soft pillow
  rc.ellipse(
    318,
    bedY - 40,
    96,
    46,
    chalkOpts({
      strokeWidth: 3.8,
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 6,
    })
  );

  // Reclining stick figure propped up against pillow
  const breath = Math.sin(tSec * 2.2) * 2.5;
  const hipX = 438;
  const hipY = bedY - 26;
  const shoulderX = 374;
  const shoulderY = bedY - 110 + breath;
  const headX = 358;
  const headY = shoulderY - 42;

  // Torso
  rc.curve(
    [
      [hipX, hipY],
      [402, bedY - 68],
      [shoulderX, shoulderY],
    ],
    chalkOpts({ seed: boilSeed + 10 })
  );

  // Legs resting on bed
  rc.curve(
    [
      [hipX, hipY],
      [540, bedY - 58],
      [645, bedY - 22],
    ],
    chalkOpts({ seed: boilSeed + 11 })
  );
  rc.curve(
    [
      [hipX, hipY],
      [560, bedY - 34],
      [670, bedY - 20],
    ],
    chalkOpts({ stroke: COLORS.chalkSoft, strokeWidth: 3.8, seed: boilSeed + 12 })
  );

  // Head tilted down slightly toward phone
  rc.circle(
    headX,
    headY,
    58,
    chalkOpts({
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 13,
    })
  );

  // Eye looking toward phone screen
  ctx.save();
  ctx.fillStyle = COLORS.chalk;
  ctx.beginPath();
  ctx.arc(headX + 12, headY + 4, 3.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Arm holding smartphone
  const handX = 478;
  const handY = bedY - 128 + breath * 0.6;
  rc.curve(
    [
      [shoulderX, shoulderY + 8],
      [424, shoulderY + 26],
      [handX, handY],
    ],
    chalkOpts({ strokeWidth: 4.0, seed: boilSeed + 14 })
  );

  // Smartphone with warm night-lamp amber glow (#FFAA00)
  const phoneX = handX + 2;
  const phoneY = handY - 38;

  if (phoneScreenOn) {
    const glow = ctx.createRadialGradient(phoneX, phoneY + 12, 8, phoneX - 24, phoneY - 6, 175);
    glow.addColorStop(0, 'rgba(255, 170, 0, 0.30)');
    glow.addColorStop(0.55, 'rgba(255, 170, 0, 0.08)');
    glow.addColorStop(1, 'rgba(255, 170, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(phoneX - 24, phoneY - 6, 175, 0, Math.PI * 2);
    ctx.fill();
  }

  rc.polygon(
    [
      [phoneX, phoneY],
      [phoneX + 24, phoneY - 14],
      [phoneX + 36, phoneY + 34],
      [phoneX + 12, phoneY + 48],
    ],
    chalkOpts({
      strokeWidth: 3.6,
      fill: phoneScreenOn ? COLORS.amber : COLORS.chalkMuted,
      fillStyle: 'solid',
      seed: boilSeed + 15,
    })
  );

  return { headX, headY, phoneX, phoneY };
}

/**
 * Deterministic floating notification / video window cards.
 */
const FLOATING_CARDS = Array.from({ length: 24 }, (_, idx) => {
  const angle = idx * 2.39996;
  const radius = 155 + (idx % 5) * 62;
  return {
    baseX: 545 + Math.cos(angle) * radius * 1.15,
    baseY: 660 + Math.sin(angle) * radius * 0.68,
    w: 60 + (idx % 4) * 14,
    h: 42 + (idx % 3) * 12,
    delay: (idx / 24) * 0.55,
    driftSpeed: 1.2 + (idx % 4) * 0.45,
    phase: idx * 1.1,
    hasAccent: idx % 3 === 0,
    isVideo: idx % 2 === 0,
  };
});

function drawFloatingCards(rc, ctx, p, tSec, boilSeed, opacityScale = 1) {
  FLOATING_CARDS.forEach((card, idx) => {
    const appear = clamp01((p - card.delay) * 3.5) * opacityScale;
    if (appear <= 0.04) return;

    const floatX = Math.sin(tSec * card.driftSpeed + card.phase) * 14;
    const floatY = Math.cos(tSec * (card.driftSpeed * 0.9) + card.phase) * 16 - appear * 10;
    const x = card.baseX + floatX - card.w / 2;
    const y = card.baseY + floatY - card.h / 2;

    ctx.save();
    ctx.globalAlpha *= appear * 0.92;

    rc.rectangle(
      x,
      y,
      card.w,
      card.h,
      chalkOpts({
        stroke: card.hasAccent ? COLORS.amber : COLORS.chalk,
        strokeWidth: card.hasAccent ? 3.2 : 2.8,
        fill: COLORS.fillMask,
        fillStyle: 'solid',
        seed: boilSeed + 100 + idx,
      })
    );

    if (card.isVideo) {
      const cx = x + card.w / 2;
      const cy = y + card.h / 2;
      rc.polygon(
        [
          [cx - 6, cy - 7],
          [cx + 8, cy],
          [cx - 6, cy + 7],
        ],
        chalkOpts({
          stroke: card.hasAccent ? COLORS.amber : COLORS.chalkSoft,
          strokeWidth: 2.0,
          fill: card.hasAccent ? COLORS.amber : COLORS.chalkSoft,
          fillStyle: 'solid',
          seed: 300 + idx,
        })
      );
    } else {
      rc.circle(
        x + 12,
        y + 13,
        8,
        chalkOpts({
          stroke: COLORS.amber,
          strokeWidth: 1.8,
          fill: COLORS.amber,
          fillStyle: 'solid',
          seed: 400 + idx,
        })
      );
      rc.line(
        x + 22,
        y + 13,
        x + card.w - 10,
        y + 13,
        chalkOpts({ stroke: COLORS.chalkSoft, strokeWidth: 2.2, seed: 500 + idx })
      );
      rc.line(
        x + 10,
        y + 26,
        x + card.w - 14,
        y + 26,
        chalkOpts({ stroke: COLORS.chalkMuted, strokeWidth: 2.0, seed: 600 + idx })
      );
    }

    ctx.restore();
  });
}

/**
 * Scene 1: Giriş
 */
function drawSceneGiris(rc, ctx, p, tSec, boilSeed) {
  const { headX, headY } = drawRecliningFigureWithPhone(rc, ctx, tSec, boilSeed, {
    phoneScreenOn: true,
    bedY: 940,
  });

  const cloudScale = lerp(0.75, 1.0, easeOutCubic(p));
  drawScribbleCloud(rc, headX + 8, headY - 95, cloudScale, boilSeed + 30, false);
}

/**
 * Scene 2: Zihinsel Yük
 */
function drawSceneZihinselYuk(rc, ctx, p, tSec, boilSeed) {
  const { headX, headY } = drawRecliningFigureWithPhone(rc, ctx, tSec, boilSeed, {
    phoneScreenOn: true,
    bedY: 940,
  });

  const cloudScale = lerp(1.0, 2.05, easeOutCubic(p));
  drawScribbleCloud(rc, headX + 35, headY - 115 - p * 25, cloudScale, boilSeed + 40, true);

  drawFloatingCards(rc, ctx, p, tSec, boilSeed, 1);
}

/**
 * Scene 3: Bölünme
 */
function drawSceneBolunme(rc, ctx, p, tSec, boilSeed) {
  const cx = 560;
  const groundY = 1010;
  const scatter = easeOutCubic(p);

  // Ground line
  rc.line(
    180,
    groundY,
    940,
    groundY,
    chalkOpts({ stroke: COLORS.chalkSoft, strokeWidth: 3.0, seed: boilSeed + 200 })
  );

  // Single striking amber focal word (#FFAA00) — fades out cleanly by 00:19 before "Suçluluk..."
  const fadeIn = easeOutCubic(clamp01(p * 6));
  const fadeOut = tSec >= 19.0 ? 0 : tSec > 18.6 ? clamp01(1 - (tSec - 18.6) / 0.4) : 1;
  const wordAlpha = fadeIn * fadeOut;

  if (wordAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha *= wordAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255, 170, 0, 0.35)';
    ctx.shadowBlur = 20;
    ctx.fillStyle = COLORS.amber;
    ctx.font = "800 80px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText('BÖLÜNDÜ', cx, 455);
    ctx.shadowBlur = 0;

    const wordHalfW = ctx.measureText('BÖLÜNDÜ').width / 2;
    rc.line(
      cx - wordHalfW - 88,
      455,
      cx - wordHalfW - 28,
      455,
      chalkOpts({ stroke: COLORS.amber, strokeWidth: 3.2, seed: boilSeed + 201 })
    );
    rc.line(
      cx + wordHalfW + 28,
      455,
      cx + wordHalfW + 88,
      455,
      chalkOpts({ stroke: COLORS.amber, strokeWidth: 3.2, seed: boilSeed + 202 })
    );
    ctx.restore();
  }

  // Central stick figure with trembling dashed torso
  const tremor = Math.sin(tSec * 14) * 2.5 * scatter;
  const hipY = groundY - 125;
  const shoulderY = groundY - 255;
  const headY = shoulderY - 52;

  rc.circle(
    cx + tremor,
    headY,
    62,
    chalkOpts({
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 210,
    })
  );

  for (let seg = 0; seg < 4; seg++) {
    const sy0 = lerp(shoulderY, hipY, seg / 4);
    const sy1 = lerp(shoulderY, hipY, (seg + 0.65) / 4);
    const offset = (seg % 2 === 0 ? -1 : 1) * 14 * scatter;
    rc.line(cx + offset, sy0, cx + offset, sy1, chalkOpts({ seed: boilSeed + 212 + seg }));
  }

  // Legs
  rc.line(cx - 8, hipY, cx - 34, groundY, chalkOpts({ seed: boilSeed + 220 }));
  rc.line(cx + 8, hipY, cx + 34, groundY, chalkOpts({ seed: boilSeed + 221 }));

  // Arms
  rc.curve(
    [
      [cx - 8, shoulderY + 12],
      [cx - 48, shoulderY + 55],
      [cx - 32, shoulderY + 95],
    ],
    chalkOpts({ strokeWidth: 4.0, seed: boilSeed + 222 })
  );
  rc.curve(
    [
      [cx + 8, shoulderY + 12],
      [cx + 48, shoulderY + 55],
      [cx + 32, shoulderY + 95],
    ],
    chalkOpts({ strokeWidth: 4.0, seed: boilSeed + 223 })
  );

  // Scattering dashed chalk fragments drifting left & right
  for (let i = 0; i < 16; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const baseY = lerp(shoulderY - 15, hipY + 35, row / 7);
    const dist = 45 + (row % 3) * 32 + scatter * (140 + (i % 4) * 42);
    const segLen = 22 + (i % 3) * 14;
    const yDrift = Math.sin(tSec * 2 + i) * 6 + (row - 3.5) * 8 * scatter;

    const x1 = cx + dir * dist;
    const x2 = x1 + dir * segLen;
    const isAccent = i % 4 === 1;

    ctx.save();
    ctx.globalAlpha *= lerp(0.95, 0.4, scatter * 0.65);
    rc.line(
      x1,
      baseY + yDrift,
      x2,
      baseY + yDrift + dir * 4,
      chalkOpts({
        stroke: isAccent ? COLORS.amber : COLORS.chalk,
        strokeWidth: isAccent ? 3.8 : 3.2,
        seed: boilSeed + 240 + i,
      })
    );
    ctx.restore();
  }
}

/**
 * Scene 4: Çözüm
 */
function drawSceneCozum(rc, ctx, p, tSec, boilSeed) {
  const groundY = 985;
  const calm = easeOutCubic(p);

  // Ground horizon
  rc.line(180, groundY, 940, groundY, chalkOpts({ strokeWidth: 3.6, seed: boilSeed + 300 }));

  // Phone placed quietly on the ground
  const phoneX = 710;
  const phoneY = groundY - 8;
  rc.polygon(
    [
      [phoneX, phoneY],
      [phoneX + 54, phoneY - 6],
      [phoneX + 66, phoneY + 4],
      [phoneX + 12, phoneY + 10],
    ],
    chalkOpts({
      strokeWidth: 3.4,
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 305,
    })
  );

  // Calm protagonist lifting head upward for a deep breath
  const fx = 465;
  const breathLift = Math.sin(tSec * 1.8) * 3;
  const headTiltY = lerp(6, -14, calm);
  const headTiltX = lerp(4, 10, calm);

  const hipY = groundY - 115;
  const shoulderY = groundY - 235 + breathLift;
  const headX = fx + headTiltX;
  const headY = shoulderY - 52 + headTiltY * 0.3;

  // Soft warm night-lamp amber aura behind calm figure
  const aura = ctx.createRadialGradient(fx, shoulderY - 20, 20, fx, shoulderY - 20, 250);
  aura.addColorStop(0, `rgba(255, 170, 0, ${0.15 * calm})`);
  aura.addColorStop(1, 'rgba(255, 170, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(fx, shoulderY - 20, 250, 0, Math.PI * 2);
  ctx.fill();

  // Legs & torso
  rc.line(fx, hipY, fx - 24, groundY, chalkOpts({ seed: boilSeed + 310 }));
  rc.line(fx, hipY, fx + 24, groundY, chalkOpts({ seed: boilSeed + 311 }));
  rc.line(fx, hipY, fx, shoulderY, chalkOpts({ seed: boilSeed + 312 }));

  // Relaxed arms
  rc.curve(
    [
      [fx, shoulderY + 10],
      [fx - 34, shoulderY + 58],
      [fx - 26, shoulderY + 110],
    ],
    chalkOpts({ strokeWidth: 4.0, seed: boilSeed + 313 })
  );
  rc.curve(
    [
      [fx, shoulderY + 10],
      [fx + 34, shoulderY + 58],
      [fx + 28, shoulderY + 108],
    ],
    chalkOpts({ strokeWidth: 4.0, seed: boilSeed + 314 })
  );

  // Head lifted calmly
  rc.circle(
    headX,
    headY,
    62,
    chalkOpts({
      fill: COLORS.fillMask,
      fillStyle: 'solid',
      seed: boilSeed + 315,
    })
  );

  // Eye looking peacefully upward
  ctx.save();
  ctx.fillStyle = COLORS.chalk;
  ctx.beginPath();
  ctx.arc(headX + 12, headY - 5 - calm * 3, 3.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Rising breath arcs
  for (let i = 0; i < 3; i++) {
    const arcAlpha = clamp01((calm - i * 0.16) * 2);
    if (arcAlpha <= 0.05) continue;
    ctx.save();
    ctx.globalAlpha *= arcAlpha * 0.78;
    const r = 135 + i * 58 + Math.sin(tSec * 2 + i) * 4;
    rc.arc(
      fx + 6,
      headY - 20,
      r * 2,
      r * 1.4,
      Math.PI * 1.22,
      Math.PI * 1.78,
      false,
      chalkOpts({
        stroke: i === 0 ? COLORS.amber : COLORS.silver,
        strokeWidth: i === 0 ? 3.2 : 2.4,
        seed: boilSeed + 330 + i,
      })
    );
    ctx.restore();
  }
}

/**
 * Scene 5: Kapanış — Pure black (#0A0A0B) with closed notebook icon and callToAction text/subtext.
 */
function drawSceneKapanis(rc, ctx, p, tSec, boilSeed, scriptData) {
  const cx = WIDTH / 2;

  // Pitch dark closing canvas (#0A0A0B)
  ctx.save();
  ctx.fillStyle = COLORS.darkClosing;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();

  const fade = easeOutCubic(clamp01(p * 3.2));
  ctx.save();
  ctx.globalAlpha *= fade;

  // Subtle amber night-lamp glow behind minimal closed notebook icon
  const bookW = 132;
  const bookH = 170;
  const bx = cx - bookW / 2;
  const by = 520;

  const glow = ctx.createRadialGradient(cx, by + bookH / 2, 10, cx, by + bookH / 2, 240);
  glow.addColorStop(0, 'rgba(255, 170, 0, 0.14)');
  glow.addColorStop(1, 'rgba(255, 170, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, by + bookH / 2, 240, 0, Math.PI * 2);
  ctx.fill();

  // Minimal chalk closed notebook icon
  rc.rectangle(
    bx,
    by,
    bookW,
    bookH,
    chalkOpts({
      strokeWidth: 3.6,
      fill: '#121316',
      fillStyle: 'solid',
      seed: boilSeed + 400,
    })
  );
  rc.line(
    bx + 20,
    by + 4,
    bx + 20,
    by + bookH - 4,
    chalkOpts({ stroke: COLORS.silver, strokeWidth: 2.2, seed: boilSeed + 401 })
  );
  rc.polygon(
    [
      [cx + 14, by + bookH - 2],
      [cx + 32, by + bookH - 2],
      [cx + 32, by + bookH + 40],
      [cx + 23, by + bookH + 31],
      [cx + 14, by + bookH + 40],
    ],
    chalkOpts({
      stroke: COLORS.amber,
      strokeWidth: 2.6,
      fill: COLORS.amber,
      fillStyle: 'solid',
      seed: boilSeed + 404,
    })
  );

  // Subtle horizontal notebook closing rule
  const halfLine = 160 * easeOutCubic(clamp01(p * 2.5));
  rc.line(
    cx - halfLine,
    795,
    cx + halfLine,
    795,
    chalkOpts({ stroke: COLORS.amber, strokeWidth: 3.0, seed: boilSeed + 410 })
  );

  // Centered callToAction.text + callToAction.subtext
  const cta = scriptData?.callToAction || {};
  const ctaText = cta.text || 'Bunu bugün yorgun hisseden birine gönder.';
  const ctaSubtext =
    cta.subtext || "Bugünlük bu sayfayı kapat. Yarın akşam 20.00'de yeni bir sayfada buluşuruz.";

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = COLORS.chalk;
  ctx.font = "800 44px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  const textLines = wrapTextLines(ctx, ctaText, 820);
  textLines.forEach((line, idx) => {
    ctx.fillText(line, cx, 895 + idx * 58);
  });

  const subStartY = 895 + textLines.length * 58 + 38;
  ctx.fillStyle = COLORS.silver;
  ctx.font = "500 28px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  const sentenceLines = ctaSubtext
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const subLines = sentenceLines.flatMap((sent) => wrapTextLines(ctx, sent, 920));
  subLines.forEach((line, idx) => {
    ctx.fillText(line, cx, subStartY + idx * 44);
  });

  ctx.restore();
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (current && ctx.measureText(test).width > maxWidth) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Draws Plus Jakarta Sans category header and ExtraBold title that fades out after 3500ms.
 */
function drawHeader(rc, ctx, scriptData, timestampMs, speechEndMs, isDarkClosing) {
  if (isDarkClosing) return;

  ctx.save();

  const leftX = 115; // Clear of x = 60 spiral holes

  // Category label ('ZİHİN · TÜKENMİŞLİK'): Plus Jakarta Sans 500, #8A8F98
  ctx.fillStyle = COLORS.silver;
  ctx.font = "500 28px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textBaseline = 'middle';

  const categoryText = (scriptData.category || 'ZİHİN · TÜKENMİŞLİK').toUpperCase();
  ctx.textAlign = 'left';
  ctx.fillText(categoryText, leftX, 114);

  // Subtle amber dot beside category
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.arc(leftX + ctx.measureText(categoryText).width + 18, 114, 5, 0, Math.PI * 2);
  ctx.fill();

  // Episode title: visible from 0ms, fades out smoothly after 3500ms (3500ms -> 4200ms)
  const titleFadeEndMs = 4200;
  if (!isDarkClosing && timestampMs < titleFadeEndMs && timestampMs <= speechEndMs && scriptData.title) {
    const titleAlpha =
      timestampMs <= 3500
        ? 1
        : clamp01(1 - easeInOutSine((timestampMs - 3500) / (titleFadeEndMs - 3500)));

    if (titleAlpha > 0.01) {
      ctx.globalAlpha = titleAlpha;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.chalk;
      ctx.font = "800 40px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

      const titleLines = wrapTextLines(ctx, scriptData.title, WIDTH - leftX - 82);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, leftX, 198 + idx * 54);
      });

      const underlineY = 198 + titleLines.length * 54 - 8;
      rc.line(
        leftX,
        underlineY,
        leftX + 185,
        underlineY,
        chalkOpts({ stroke: COLORS.amber, strokeWidth: 3.0, seed: 42 })
      );
    }
  }

  ctx.restore();
}

/**
 * Draws Plus Jakarta Sans 700 56px (-0.5px tracking) subtitles with #9CA3AF passive words and #FFAA00 active word.
 */
function drawSubtitles(ctx, chunks, words, timestampMs, speechEndMs) {
  if (!chunks.length || timestampMs > speechEndMs + 180) return;

  const tSec = timestampMs / 1000;

  let activeChunk = null;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const nextChunk = chunks[i + 1];
    const windowStart = i === 0 ? 0 : chunk.startSec - 0.08;
    const windowEnd = nextChunk ? nextChunk.startSec - 0.08 : speechEndMs / 1000 + 0.18;
    if (tSec >= windowStart && tSec <= windowEnd) {
      activeChunk = chunk;
      break;
    }
  }

  if (!activeChunk) return;

  let activeWordRef = null;
  for (const w of words) {
    if (tSec >= w.start && tSec <= w.end) {
      activeWordRef = w;
      break;
    }
  }

  ctx.save();
  ctx.font = "700 56px 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.letterSpacing = '-0.5px';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const lineHeight = 82;
  const totalHeight = (activeChunk.lines.length - 1) * lineHeight;
  const baseY = 1365 - totalHeight / 2;
  const spaceWidth = ctx.measureText(' ').width;

  activeChunk.lines.forEach((lineWords, lineIdx) => {
    const wordWidths = lineWords.map((w) => ctx.measureText(w.word).width);
    const totalLineWidth =
      wordWidths.reduce((sum, w) => sum + w, 0) + spaceWidth * Math.max(0, lineWords.length - 1);

    let cursorX = Math.max(115, (WIDTH - totalLineWidth) / 2);
    const lineY = baseY + lineIdx * lineHeight;

    lineWords.forEach((wordObj, wIdx) => {
      const wWidth = wordWidths[wIdx];
      const isActive = wordObj === activeWordRef;

      if (isActive) {
        ctx.fillStyle = COLORS.amberSoft;
        ctx.beginPath();
        ctx.roundRect(cursorX - 8, lineY - 30, wWidth + 16, 60, 10);
        ctx.fill();

        ctx.shadowColor = 'rgba(255, 170, 0, 0.55)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = COLORS.amber;
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = COLORS.subtitlePassive;
      }

      ctx.fillText(wordObj.word, cursorX, lineY);
      ctx.shadowBlur = 0;
      cursorX += wWidth + spaceWidth;
    });
  });

  ctx.restore();
}

/**
 * Draws a subtle night-lamp amber progress line near the bottom of the notebook.
 */
function drawFooterProgress(ctx, timestampMs, totalDurationMs, isDarkClosing) {
  const ratio = clamp01(timestampMs / Math.max(1, totalDurationMs));
  const barW = 460;
  const barX = (WIDTH - barW) / 2;
  const barY = 1795;

  ctx.save();
  ctx.fillStyle = isDarkClosing ? 'rgba(234, 234, 234, 0.12)' : 'rgba(234, 234, 234, 0.14)';
  ctx.fillRect(barX, barY, barW, 4);
  ctx.fillStyle = COLORS.amber;
  ctx.fillRect(barX, barY, barW * ratio, 4);
  ctx.restore();
}

async function fetchJsonWithFallback(urls) {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // Try next fallback URL
    }
  }
  return null;
}

async function initEngine() {
  const params = new URLSearchParams(window.location.search);
  const episodeId = params.get('episode')?.trim() || '';
  const isRenderMode = params.has('render') || navigator.webdriver === true;
  document.body.classList.add(isRenderMode ? 'render-mode' : 'preview-mode');

  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const rc = window.rough.canvas(canvas);
  const paperBuffer = createDarkNotebookBuffer();

  // Wait briefly for Google Fonts before computing Plus Jakarta Sans subtitle widths
  await Promise.race([
    document.fonts.ready,
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]).catch(() => {});

  const scriptCandidates = episodeId
    ? [`/data/episodes/${encodeURIComponent(episodeId)}.json`, '/data/script.json']
    : ['/data/episodes/episode_01.json', '/data/script.json'];

  const alignCandidates = episodeId
    ? [`/output/episodes/${encodeURIComponent(episodeId)}/alignment.json`, '/output/alignment.json']
    : ['/output/episodes/episode_01/alignment.json', '/output/alignment.json'];

  const [loadedScript, loadedAlign] = await Promise.all([
    fetchJsonWithFallback(scriptCandidates),
    fetchJsonWithFallback(alignCandidates),
  ]);

  const scriptData = loadedScript || {
    category: 'ZİHİN · TÜKENMİŞLİK',
    title: 'Bütün gün hiçbir şey yapmadın ama neden bu kadar yorgunsun?',
    script: '',
    callToAction: {
      text: 'Bunu bugün yorgun hisseden birine gönder.',
      subtext: "Bugünlük bu sayfayı kapat. Yarın akşam 20.00'de yeni bir sayfada buluşuruz.",
    },
  };

  const words = Array.isArray(loadedAlign) ? loadedAlign : [];
  const timeline = buildTimeline(words, 3000);
  const chunks = buildSubtitleChunks(words, ctx);

  function renderSceneById(sceneId, sceneProgress, tSec, boilSeed) {
    switch (sceneId) {
      case 'giris':
        drawSceneGiris(rc, ctx, sceneProgress, tSec, boilSeed);
        break;
      case 'zihinsel_yuk':
        drawSceneZihinselYuk(rc, ctx, sceneProgress, tSec, boilSeed);
        break;
      case 'bolunme':
        drawSceneBolunme(rc, ctx, sceneProgress, tSec, boilSeed);
        break;
      case 'cozum':
        drawSceneCozum(rc, ctx, sceneProgress, tSec, boilSeed);
        break;
      case 'kapanis':
        drawSceneKapanis(rc, ctx, sceneProgress, tSec, boilSeed, scriptData);
        break;
    }
  }

  let currentMs = 0;

  window.seekTo = function seekTo(timestampMs) {
    currentMs = Math.max(0, Math.min(timestampMs, timeline.totalDurationMs));
    const tSec = currentMs / 1000;
    const boilSeed = Math.floor(currentMs / 180) + 1;

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(paperBuffer, 0, 0);

    const { scenes, speechEndMs, totalDurationMs } = timeline;
    let activeIdx = scenes.findIndex((s) => currentMs >= s.startMs && currentMs < s.endMs);
    if (activeIdx === -1) activeIdx = scenes.length - 1;

    const activeScene = scenes[activeIdx];
    const sceneDur = Math.max(1, activeScene.endMs - activeScene.startMs);
    const sceneP = clamp01((currentMs - activeScene.startMs) / sceneDur);
    const isDarkClosing = activeScene.id === 'kapanis';

    // Strict non-overlapping scene rendering (prevents ghosting / dual stick figures on any frame)
    const dipMs = 95;
    let sceneAlpha = 1;
    if (!isDarkClosing) {
      const timeFromStart = currentMs - activeScene.startMs;
      const timeToEnd = activeScene.endMs - currentMs;
      if (activeIdx > 0 && timeFromStart < dipMs) {
        sceneAlpha = easeInOutSine(timeFromStart / dipMs);
      } else if (activeIdx < scenes.length - 1 && timeToEnd < dipMs) {
        sceneAlpha = easeInOutSine(timeToEnd / dipMs);
      }
    }

    ctx.save();
    ctx.globalAlpha = sceneAlpha;
    renderSceneById(activeScene.id, sceneP, tSec, boilSeed);
    ctx.restore();

    drawHeader(rc, ctx, scriptData, currentMs, speechEndMs, isDarkClosing);
    drawSubtitles(ctx, chunks, words, currentMs, speechEndMs);
    drawFooterProgress(ctx, currentMs, totalDurationMs, isDarkClosing);

    return {
      currentMs,
      scene: activeScene.id,
      totalDurationMs,
    };
  };

  window.getTimelineInfo = () => timeline;

  window.seekTo(0);

  if (!isRenderMode) {
    setupPreviewControls(timeline, episodeId);
  }

  window.__ENGINE_READY__ = true;
}

function formatTime(ms) {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
}

function setupPreviewControls(timeline, episodeId = '') {
  const playPauseBtn = document.getElementById('playPauseBtn');
  const slider = document.getElementById('timelineSlider');
  const timeDisplay = document.getElementById('timeDisplay');
  const sceneBadge = document.getElementById('sceneBadge');

  slider.max = String(timeline.totalDurationMs);

  let isPlaying = false;
  let playheadMs = 0;
  let lastRafTs = 0;
  let rafId = null;

  const audioSrc = episodeId
    ? `/output/episodes/${encodeURIComponent(episodeId)}/audio.mp3`
    : '/output/episodes/episode_01/audio.mp3';
  const audio = new Audio(audioSrc);
  audio.preload = 'auto';
  let audioReady = false;
  audio.addEventListener('canplaythrough', () => {
    audioReady = true;
  });

  function syncUi(ms, sceneId) {
    slider.value = String(Math.round(ms));
    timeDisplay.textContent = `${formatTime(ms)} / ${formatTime(timeline.totalDurationMs)}`;
    sceneBadge.textContent = SCENE_LABELS[sceneId] || sceneId;
  }

  function step(now) {
    if (!isPlaying) return;
    if (!lastRafTs) lastRafTs = now;
    const dt = now - lastRafTs;
    lastRafTs = now;

    playheadMs =
      audioReady && !audio.paused && !audio.ended
        ? audio.currentTime * 1000
        : playheadMs + dt;

    if (playheadMs >= timeline.totalDurationMs) {
      playheadMs = timeline.totalDurationMs;
      const state = window.seekTo(playheadMs);
      syncUi(playheadMs, state.scene);
      stopPlayback();
      return;
    }

    const state = window.seekTo(playheadMs);
    syncUi(playheadMs, state.scene);
    rafId = requestAnimationFrame(step);
  }

  function startPlayback() {
    if (playheadMs >= timeline.totalDurationMs) {
      playheadMs = 0;
    }
    isPlaying = true;
    lastRafTs = 0;
    playPauseBtn.textContent = 'Duraklat';

    if (audioReady && playheadMs < timeline.speechEndMs) {
      audio.currentTime = playheadMs / 1000;
      audio.play().catch(() => {});
    }
    rafId = requestAnimationFrame(step);
  }

  function stopPlayback() {
    isPlaying = false;
    playPauseBtn.textContent = 'Oynat';
    if (!audio.paused) audio.pause();
    if (rafId) cancelAnimationFrame(rafId);
  }

  playPauseBtn.addEventListener('click', () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  });

  slider.addEventListener('input', (e) => {
    playheadMs = Number(e.target.value);
    if (audioReady) {
      audio.currentTime = Math.min(playheadMs, timeline.speechEndMs) / 1000;
    }
    const state = window.seekTo(playheadMs);
    syncUi(playheadMs, state.scene);
  });

  const initial = window.seekTo(0);
  syncUi(0, initial.scene);
}

initEngine().catch((err) => {
  console.error('[Engine Hatasi]', err);
});
