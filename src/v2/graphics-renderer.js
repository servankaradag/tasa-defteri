import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CHROMIUM_LINUX_ARGS } from '../services/capture.js';
import { buildEditGuideMarkdown, buildEditGuideSrt } from './auto-director.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const TEMPLATE_DIR = path.join(__dirname, 'template');
const ASSETS_DIR = path.join(PROJECT_ROOT, 'assets');
const LOGOS_DIR = path.join(ASSETS_DIR, 'logos');
const ROUGH_JS_PATH = path.join(PROJECT_ROOT, 'src', 'template', 'rough.min.js');
const GSAP_JS_PATH = path.join(PROJECT_ROOT, 'node_modules', 'gsap', 'dist', 'gsap.min.js');

export function getRenderConcurrency() {
  const envVal = Number(process.env.RENDER_CONCURRENCY);
  if (Number.isInteger(envVal) && envVal >= 1 && envVal <= 8) return envVal;
  const cpuCount = Math.max(2, os.cpus()?.length || 4);
  return Math.min(4, Math.max(2, Math.floor(cpuCount / 2)));
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

const REQUIRED_LOCAL_FONTS = [
  '600 48px "Newsreader"',
  '700 48px "Newsreader"',
  'italic 600 48px "Newsreader"',
  'italic 700 48px "Newsreader"',
  '400 24px "IBM Plex Sans"',
  '500 24px "IBM Plex Sans"',
  '600 24px "IBM Plex Sans"',
  '700 24px "IBM Plex Sans"',
  '400 20px "IBM Plex Mono"',
  '500 20px "IBM Plex Mono"',
  '600 20px "IBM Plex Mono"',
];

async function ensureLocalFontsLoaded(page) {
  await page.evaluate(async (specs) => {
    const sample = 'AaBbCcDdEeFfGgğĞıİöÖşŞüÜçÇ0123456789.,:;!?$₺%';
    await Promise.all(specs.map((spec) => document.fonts.load(spec, sample)));
    await document.fonts.ready;
  }, REQUIRED_LOCAL_FONTS);
}

function startGraphicsServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = reqUrl.pathname === '/' ? '/index.html' : decodeURIComponent(reqUrl.pathname);

      let target;
      let allowedRoot;
      if (pathname === '/rough.min.js') {
        target = ROUGH_JS_PATH;
        allowedRoot = path.dirname(ROUGH_JS_PATH);
      } else if (pathname === '/gsap.min.js') {
        target = GSAP_JS_PATH;
        allowedRoot = path.dirname(GSAP_JS_PATH);
      } else if (pathname.startsWith('/logos/')) {
        target = path.resolve(path.join(LOGOS_DIR, pathname.slice('/logos/'.length)));
        allowedRoot = LOGOS_DIR;
      } else if (pathname.startsWith('/assets/')) {
        target = path.resolve(path.join(ASSETS_DIR, pathname.slice('/assets/'.length)));
        allowedRoot = ASSETS_DIR;
      } else {
        target = path.resolve(path.join(TEMPLATE_DIR, pathname.slice(1)));
        allowedRoot = TEMPLATE_DIR;
      }

      if (!target.startsWith(allowedRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const data = await fs.readFile(target);
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not Found');
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function isTransparentSegment(seg) {
  return Boolean(seg.background?.source || seg.props?.transparent);
}

function hashSegment(seg, width, height, fps) {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        engineRev: 'v5.0.1-snappy-pacing-living-canvas',
        template: seg.template,
        props: seg.props,
        transparent: isTransparentSegment(seg),
        durationSec: seg.durationSec,
        width,
        height,
        fps,
      })
    )
    .digest('hex')
    .slice(0, 16);
}

async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pipes sequential PNG buffers directly to FFmpeg stdin (image2pipe).
 * Uses lossless RGBA PNG-in-MOV when alpha transparency is required for B-roll overlay,
 * or H.264 MP4 for opaque motion graphics.
 */
function createClipEncoder({ outputPath, fps = 30, transparent = false, codecMode = 'auto', inputCodec = 'png' }) {
  const safeInputCodec = !transparent && inputCodec === 'mjpeg' ? 'mjpeg' : 'png';
  const args = [
    '-y',
    '-f',
    'image2pipe',
    '-vcodec',
    safeInputCodec,
    '-framerate',
    String(fps),
    '-i',
    'pipe:0',
    '-an',
  ];

  if (codecMode === 'prores_4444') {
    args.push(
      '-c:v',
      'prores_ks',
      '-profile:v',
      '4444',
      '-pix_fmt',
      'yuva444p10le',
      '-alpha_bits',
      '16',
      '-r',
      String(fps),
      outputPath
    );
  } else if (transparent) {
    args.push('-c:v', 'png', '-pix_fmt', 'rgba', '-r', String(fps), outputPath);
  } else if (codecMode === 'h264_basetrack') {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-maxrate',
      '8M',
      '-bufsize',
      '16M',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(fps),
      '-video_track_timescale',
      '15360',
      '-movflags',
      '+faststart',
      outputPath
    );
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '17',
      '-preset',
      'fast',
      '-r',
      String(fps),
      '-video_track_timescale',
      '15360',
      '-movflags',
      '+faststart',
      outputPath
    );
  }

  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const done = new Promise((resolve, reject) => {
    proc.on('error', (err) => reject(new Error(`FFmpeg grafik kodlayici hatasi: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve(outputPath);
      else reject(new Error(`FFmpeg grafik cikis kodu ${code}:\n${stderr.slice(-600)}`));
    });
  });

  const writeFrame = (buffer) =>
    new Promise((resolve, reject) => {
      const ok = proc.stdin.write(buffer, (err) => {
        if (err) reject(err);
      });
      if (ok) resolve();
      else proc.stdin.once('drain', resolve);
    });

  const finish = () => {
    proc.stdin.end();
    return done;
  };

  const abort = () => {
    try {
      proc.stdin.destroy();
    } catch {}
    try {
      if (!proc.killed) proc.kill('SIGKILL');
    } catch {}
  };

  return { writeFrame, finish, abort, proc };
}

/**
 * Renders ONLY short 3-5 second 1920x1080 Canvas data-visualization clips via Playwright + FFmpeg pipe.
 */
export async function renderMotionGraphicClips({
  episode,
  forceGraphics = false,
  onProgress = () => {},
}) {
  const width = episode.resolution?.width || 1920;
  const height = episode.resolution?.height || 1080;
  const fps = episode.fps || 30;

  const clipsDir = path.join(PROJECT_ROOT, 'output', 'v2', episode.id, 'clips');
  await fs.mkdir(clipsDir, { recursive: true });

  const graphicSegments = (episode.timeline || []).filter(
    (seg) => seg.type === 'motion_graphic'
  );

  if (graphicSegments.length === 0) {
    return [];
  }

  // Determine which clips need fresh rendering vs. cache hits
  const pending = [];
  const results = [];

  for (const seg of graphicSegments) {
    const transparent = isTransparentSegment(seg);
    const clipExt = transparent ? '.mov' : '.mp4';
    const clipPath = path.join(clipsDir, `${seg.id}${clipExt}`);
    const hashPath = path.join(clipsDir, `${seg.id}.hash`);
    const sig = hashSegment(seg, width, height, fps);

    let cached = false;
    if (!forceGraphics && (await fileExists(clipPath)) && (await fileExists(hashPath))) {
      const storedSig = (await fs.readFile(hashPath, 'utf-8')).trim();
      if (storedSig === sig) {
        cached = true;
      }
    }

    if (cached) {
      console.log(`[V2 Grafik] Onbellekten kullanildi: ${seg.id} (${seg.template}${transparent ? ', alpha' : ''})`);
      results.push({ segmentId: seg.id, template: seg.template, clipPath, transparent, cached: true });
    } else {
      pending.push({ seg, clipPath, hashPath, sig, transparent });
    }
  }

  if (pending.length === 0) {
    return results;
  }

  const { server, port } = await startGraphicsServer();
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LINUX_ARGS,
    });

    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => {
      console.error(`\n[V2 Grafik Browser Hatasi] ${err.message}`);
    });

    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__V2_GRAPHICS_READY__ === true, { timeout: 15000 });
    await ensureLocalFontsLoaded(page);

    for (let idx = 0; idx < pending.length; idx++) {
      const { seg, clipPath, hashPath, sig, transparent } = pending[idx];
      const durationMs = Math.max(1000, Math.round((Number(seg.durationSec) || 4) * 1000));
      const totalFrames = Math.ceil((durationMs / 1000) * fps);
      const deltaMs = 1000 / fps;

      // Preload any external SVG/PNG brand logos referenced in segment props
      const logoIds = new Set();
      if (Array.isArray(seg.props?.items)) {
        for (const it of seg.props.items) {
          if (it.logo || it.brand) logoIds.add(String(it.logo || it.brand).toLowerCase());
        }
      }
      if (seg.props?.left?.logo) logoIds.add(String(seg.props.left.logo).toLowerCase());
      if (seg.props?.right?.logo) logoIds.add(String(seg.props.right.logo).toLowerCase());
      if (logoIds.size > 0) {
        await page.evaluate((ids) => window.preloadLogos?.(ids), Array.from(logoIds));
      }

      // Preload optional evidence/article image for headline_card or custom templates
      if (seg.props?.image) {
        const rawImg = String(seg.props.image).replace(/\\/g, '/');
        const imgUrl = rawImg.startsWith('http://') || rawImg.startsWith('https://') || rawImg.startsWith('/')
          ? rawImg
          : rawImg.startsWith('assets/')
            ? `/${rawImg}`
            : `/assets/${rawImg}`;
        await page.evaluate(
          ({ key, url }) => window.preloadImages?.([{ key, url }]),
          { key: seg.props.image, url: imgUrl }
        );
      }

      if (seg.props?.mascot?.pose && seg.props.mascot.pose !== 'none') {
        await page.evaluate((poses) => window.preloadMascots?.(poses), [seg.props.mascot.pose]);
      }

      console.log(
        `[V2 Grafik] (${idx + 1}/${pending.length}) Render ediliyor: ${seg.id} [${seg.template}${transparent ? ' + ALPHA' : ''}, ${seg.durationSec}s, ${totalFrames} kare]`
      );

      const startTime = Date.now();
      const encoder = createClipEncoder({ outputPath: clipPath, fps, transparent });
      const effectiveProps = { ...(seg.props || {}), transparent };

      for (let f = 0; f < totalFrames; f++) {
        const currentMs = f * deltaMs;
        await page.evaluate(
          ({ template, props, ms, dur }) => window.renderGraphic(template, props, ms, dur),
          { template: seg.template, props: effectiveProps, ms: currentMs, dur: durationMs }
        );
        const pngBuf = await page.screenshot({ type: 'png', omitBackground: transparent });
        await encoder.writeFrame(pngBuf);

        if ((f + 1) % 15 === 0 || f + 1 === totalFrames) {
          onProgress({
            segmentId: seg.id,
            frame: f + 1,
            totalFrames,
            pct: Math.round(((f + 1) / totalFrames) * 100),
          });
        }
      }

      await encoder.finish();
      await fs.writeFile(hashPath, sig, 'utf-8');
      const sec = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[V2 Grafik] Hazir: ${path.basename(clipPath)} (${sec}s)`);

      results.push({ segmentId: seg.id, template: seg.template, clipPath, transparent, cached: false });
    }

    return results;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }
}

// ============================================================================
// CAPCUT STANDALONE INFOGRAPHIC FACTORY (ProRes 4444 / Chroma Green / Full MP4 + Beat SFX)
// ============================================================================

const SFX_DIR = path.join(PROJECT_ROOT, 'assets', 'sfx');
const CAPCUT_CLIPS_DIR = path.join(PROJECT_ROOT, 'output', 'capcut_clips');

function buildTemplateSfxCues(template, props = {}, durationSec = 4.5) {
  const cues = [];
  const durMs = Math.max(1000, Math.round(durationSec * 1000));

  if (template === 'rolling_counter') {
    const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
    const fromVal = Number(props.fromValue ?? props.startValue ?? 0) || 0;
    if (toVal === 0 || fromVal === toVal) {
      // Static-zero / static target: single crisp impact pop instead of counter rise
      cues.push({ file: 'pop_hit.mp3', atSec: 0.16, volumeDb: -6 });
    } else {
      const spinMs = Number(props.countDurationMs) || Math.min(3200, Math.max(900, durMs * 0.72));
      cues.push({ file: 'counter_rise.mp3', atSec: 0.1, volumeDb: -8 });
      cues.push({ file: 'pop_hit.mp3', atSec: Number(((spinMs * 0.75) / 1000).toFixed(2)), volumeDb: -6 });
    }
  } else if (template === 'timeline_strip') {
    const nodes =
      Array.isArray(props.steps) && props.steps.length >= 2
        ? props.steps
        : Array.isArray(props.nodes) && props.nodes.length >= 2
          ? props.nodes
          : [0, 1, 2];
    const beatStepMs = Math.min(680, Math.max(380, (durMs * 0.48) / Math.max(1, nodes.length)));
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.14, volumeDb: -10 });
    nodes.forEach((n, idx) => {
      const tSec = Number(((280 + idx * beatStepMs) / 1000).toFixed(2));
      const isCrit = Boolean(n?.critical || n?.active);
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: isCrit ? -5 : -8 });
      if (isCrit) {
        cues.push({ file: 'whoosh_clean.mp3', atSec: Number((tSec + 0.34).toFixed(2)), volumeDb: -8 });
      }
    });
  } else if (template === 'brand_vs' || template === 'brand_comparison' || template === 'versus_split') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -9 });
    cues.push({ file: 'pop_hit.mp3', atSec: 0.34, volumeDb: -7 });
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.56, volumeDb: -9 });
  } else if (template === 'brand_alert_cards' || template === 'brand_alert_trio') {
    const items = Array.isArray(props.items) ? props.items : [{}, {}, {}];
    items.forEach((it, idx) => {
      const tSec = Number(((Number(it.delayMs ?? idx * 650)) / 1000).toFixed(2));
      cues.push({ file: idx === 0 ? 'whoosh_clean.mp3' : 'pop_hit.mp3', atSec: tSec, volumeDb: -8 });
    });
  } else if (template === 'headline_card' || template === 'evidence_card') {
    const hlDelay = Number(props.highlightDelayMs ?? 620) / 1000;
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -9 });
    cues.push({ file: 'counter_rise.mp3', atSec: Number(hlDelay.toFixed(2)), volumeDb: -12 });
    cues.push({ file: 'pop_hit.mp3', atSec: Number((hlDelay + 0.52).toFixed(2)), volumeDb: -7 });
  } else if (template === 'bar_chart') {
    const bars =
      Array.isArray(props.items) && props.items.length > 0
        ? props.items
        : Array.isArray(props.bars)
          ? props.bars
          : [{}, {}, {}, {}];
    bars.forEach((b, idx) => {
      const tSec = Number(((200 + idx * 170) / 1000).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: b?.highlight ? -6 : -10 });
    });
  } else if (template === 'stat_grid') {
    const items = Array.isArray(props.items) && props.items.length >= 2 ? props.items.slice(0, 4) : [{}, {}, {}];
    items.forEach((it, idx) => {
      const tSec = Number(((140 + idx * 180) / 1000).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: it?.highlight ? -6 : -9 });
    });
  } else if (template === 'progress_meter') {
    const curVal = Number(props.current) || 0;
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -9 });
    if (curVal > 0) {
      cues.push({ file: 'counter_rise.mp3', atSec: 0.24, volumeDb: -10 });
    }
    cues.push({ file: 'pop_hit.mp3', atSec: 0.62, volumeDb: -7 });
  } else if (template === 'checklist_card') {
    const items = Array.isArray(props.items) && props.items.length > 0 ? props.items.slice(0, 5) : [{}, {}, {}];
    const beatMs = Math.min(620, Math.max(260, (durMs * 0.56) / Math.max(1, items.length)));
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -10 });
    items.forEach((it, idx) => {
      const tSec = Number(((260 + idx * beatMs) / 1000).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: -8 });
    });
  } else if (template === 'line_chart') {
    const pts = Array.isArray(props.points) && props.points.length >= 2 ? props.points : [{}, {}, {}, {}];
    const hlIdx = Number.isInteger(Number(props.highlightIndex)) ? Number(props.highlightIndex) : pts.length - 1;
    const drawDur = Math.min(2200, Math.max(950, durMs * 0.56));
    const ratio = pts.length > 1 ? Math.max(0, Math.min(1, hlIdx / (pts.length - 1))) : 1;
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.2, volumeDb: -10 });
    cues.push({ file: 'pop_hit.mp3', atSec: Number(((220 + drawDur * ratio + 120) / 1000).toFixed(2)), volumeDb: -6 });
  } else if (template === 'callout_zoom') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.1, volumeDb: -8 });
    cues.push({ file: 'counter_rise.mp3', atSec: 0.56, volumeDb: -12 });
    cues.push({ file: 'pop_hit.mp3', atSec: 1.02, volumeDb: -7 });
  } else if (template === 'process_flow') {
    const steps = Array.isArray(props.steps) && props.steps.length >= 2 ? props.steps.slice(0, 4) : [{}, {}, {}];
    const beatMs = Math.min(540, Math.max(260, (durMs * 0.56) / steps.length));
    steps.forEach((st, idx) => {
      const tSec = Number(((180 + idx * beatMs) / 1000).toFixed(2));
      cues.push({ file: idx === 0 ? 'whoosh_clean.mp3' : 'pop_hit.mp3', atSec: tSec, volumeDb: st?.highlight ? -6 : -9 });
    });
  } else if (template === 'spectrum_gauge') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.24, volumeDb: -9 });
    cues.push({ file: 'pop_hit.mp3', atSec: 0.72, volumeDb: -6 });
  } else if (template === 'kinetic_beat' || template === 'quote_card') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -10 });
    cues.push({ file: 'pop_hit.mp3', atSec: 0.42, volumeDb: -8 });
  } else if (template === 'code_window') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.1, volumeDb: -10 });
    cues.push({ file: 'pop_hit.mp3', atSec: 0.56, volumeDb: -8 });
  } else if (template === 'browser_card') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.1, volumeDb: -9 });
    cues.push({ file: 'pop_hit.mp3', atSec: 0.52, volumeDb: -7 });
  } else if (template === 'social_toast') {
    const toasts = Array.isArray(props.toasts) && props.toasts.length > 0 ? props.toasts.slice(0, 3) : [{}];
    const beatMs = Math.min(340, Math.max(180, (durMs * 0.36) / toasts.length));
    toasts.forEach((t, idx) => {
      const tSec = Number(((120 + idx * beatMs) / 1000).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: t?.tone === 'negative' ? -6 : -8 });
    });
  } else if (template === 'claim_autopsy') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -10 });
    const parts = Array.isArray(props.parts) && props.parts.length >= 2 ? props.parts.slice(0, 4) : [{}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    parts.forEach((pt, idx) => {
      const tSec = Number((durSec * (0.16 + idx * (0.48 / parts.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: pt?.verdict === 'false' ? -7 : -10 });
    });
    cues.push({ file: 'pop_hit.mp3', atSec: Number((durSec * 0.72).toFixed(2)), volumeDb: -4 });
  } else if (template === 'document_forensics') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.1, volumeDb: -10 });
    const marks = Array.isArray(props.marks) && props.marks.length > 0 ? props.marks.slice(0, 3) : [{}];
    const durSec = Math.max(0.5, durMs / 1000);
    marks.forEach((m, idx) => {
      const tSec = Number((durSec * (0.20 + idx * (0.50 / marks.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: m?.type === 'circle' || m?.type === 'redact' ? -7 : -9 });
    });
  } else if (template === 'chat_thread') {
    const msgs = Array.isArray(props.messages) && props.messages.length >= 2 ? props.messages.slice(0, 4) : [{}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    msgs.forEach((_, idx) => {
      const tSec = Number((durSec * (0.08 + idx * (0.56 / msgs.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: -9 });
    });
    if (props.flag) {
      cues.push({ file: 'whoosh_clean.mp3', atSec: Number((durSec * 0.64).toFixed(2)), volumeDb: -8 });
    }
  } else if (template === 'causal_chain') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -10 });
    const events = Array.isArray(props.events) && props.events.length >= 3 ? props.events.slice(0, 5) : [{}, {}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    events.forEach((ev, idx) => {
      const tSec = Number((durSec * (0.08 + idx * (0.64 / events.length))).toFixed(2));
      cues.push({
        file: 'pop_hit.mp3',
        atSec: tSec,
        volumeDb: ev?.kind === 'twist' || ev?.kind === 'effect' ? -6 : -9,
      });
    });
  } else if (template === 'fork_path') {
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.1, volumeDb: -10 });
    const branches = Array.isArray(props.branches) && props.branches.length >= 2 ? props.branches.slice(0, 4) : [{}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    branches.forEach((br, idx) => {
      const tSec = Number((durSec * (0.16 + idx * (0.50 / branches.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: br?.fate === 'chosen' ? -6 : -10 });
    });
  } else if (template === 'evidence_board') {
    const nodes = Array.isArray(props.nodes) && props.nodes.length >= 3 ? props.nodes.slice(0, 6) : [{}, {}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    nodes.forEach((nd, idx) => {
      const tSec = Number((durSec * (0.06 + idx * (0.38 / nodes.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: nd?.unknown ? -7 : -10 });
    });
    cues.push({ file: 'whoosh_clean.mp3', atSec: Number((durSec * 0.44).toFixed(2)), volumeDb: -9 });
  } else if (template === 'system_map') {
    const durSec = Math.max(0.5, durMs / 1000);
    cues.push({ file: 'whoosh_clean.mp3', atSec: 0.08, volumeDb: -10 });
    const flows = Array.isArray(props.flows) && props.flows.length > 0 ? props.flows.slice(0, 4) : [{}];
    flows.forEach((_, idx) => {
      const tSec = Number((durSec * (0.18 + idx * (0.36 / flows.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: -10 });
    });
    if (props.failureId) {
      cues.push({ file: 'pop_hit.mp3', atSec: Number((durSec * 0.48).toFixed(2)), volumeDb: -5 });
    }
  } else if (template === 'layer_peel') {
    const layers = Array.isArray(props.layers) && props.layers.length >= 2 ? props.layers.slice(0, 3) : [{}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    layers.forEach((_, idx) => {
      const tSec = Number((durSec * (0.22 + idx * (0.48 / layers.length))).toFixed(2));
      cues.push({ file: 'whoosh_clean.mp3', atSec: tSec, volumeDb: -8 });
    });
    cues.push({ file: 'pop_hit.mp3', atSec: Number((durSec * 0.72).toFixed(2)), volumeDb: -6 });
  } else if (template === 'loop_cycle') {
    const nodes = Array.isArray(props.nodes) && props.nodes.length >= 3 ? props.nodes.slice(0, 5) : [{}, {}, {}];
    const durSec = Math.max(0.5, durMs / 1000);
    nodes.forEach((_, idx) => {
      const tSec = Number((durSec * (0.08 + idx * (0.42 / nodes.length))).toFixed(2));
      cues.push({ file: 'pop_hit.mp3', atSec: tSec, volumeDb: idx === Number(props.amplifyIndex) ? -6 : -10 });
    });
  } else if (template === 'before_after_wipe') {
    const durSec = Math.max(0.5, durMs / 1000);
    cues.push({ file: 'whoosh_clean.mp3', atSec: Number((durSec * 0.40).toFixed(2)), volumeDb: -6 });
    cues.push({ file: 'pop_hit.mp3', atSec: Number((durSec * 0.62).toFixed(2)), volumeDb: -7 });
  } else if (template === 'custom_scene') {
    const durSec = Math.max(0.5, durMs / 1000);
    const wipe = String(props.hatchWipe || 'none').toLowerCase();
    if (wipe === 'in' || wipe === 'both') {
      cues.push({ file: 'whoosh_clean.mp3', atSec: 0.06, volumeDb: -9 });
    }
    cues.push({ file: 'pop_hit.mp3', atSec: Number(Math.min(0.85, durSec * 0.25).toFixed(2)), volumeDb: -8 });
  }

  return cues.filter((c) => c.atSec < durationSec - 0.15);
}

async function muxEmbeddedSfx({ videoPath, outputPath, cues, durationSec, isMov = false }) {
  const existingCues = [];
  for (const cue of cues) {
    const abs = path.join(SFX_DIR, cue.file);
    if (await fileExists(abs)) {
      existingCues.push({ ...cue, absPath: abs });
    }
  }
  if (existingCues.length === 0) {
    if (videoPath !== outputPath) {
      await fs.rename(videoPath, outputPath);
    }
    return 0;
  }

  const durStr = durationSec.toFixed(3);
  const args = ['-y', '-i', videoPath];
  const filterChains = [];
  const mixInputs = [];

  existingCues.forEach((cue, idx) => {
    args.push('-i', cue.absPath);
    const inIdx = idx + 1;
    const delayMs = Math.max(0, Math.round(cue.atSec * 1000));
    const volDb = Number.isFinite(Number(cue.volumeDb)) ? Number(cue.volumeDb) : -8;
    const tag = `[sfx_${idx}]`;
    filterChains.push(
      `[${inIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${volDb}dB,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr}${tag}`
    );
    mixInputs.push(tag);
  });

  if (mixInputs.length === 1) {
    filterChains.push(`${mixInputs[0]}loudnorm=I=-14:TP=-1.5:LRA=11[aout]`);
  } else {
    filterChains.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0[mixed]`
    );
    filterChains.push(`[mixed]loudnorm=I=-14:TP=-1.5:LRA=11[aout]`);
  }

  args.push(
    '-filter_complex',
    filterChains.join(';'),
    '-map',
    '0:v:0',
    '-map',
    '[aout]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-t',
    durStr
  );
  if (!isMov) {
    args.push('-movflags', '+faststart');
  }
  args.push(outputPath);

  await new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('error', (err) => reject(new Error(`FFmpeg SFX miksaj hatasi: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg SFX cikis kodu ${code}:\n${stderr.slice(-600)}`));
    });
  });

  if (videoPath !== outputPath) {
    await fs.unlink(videoPath).catch(() => {});
  }
  return existingCues.length;
}

/**
 * Renders a standalone CapCut-ready 1920x1080 motion graphic clip with optional ProRes 4444 alpha,
 * Chroma Green background, and beat-synced embedded SFX.
 */
export async function renderStandaloneGraphicClip({
  template = 'rolling_counter',
  props = {},
  durationSec = 4.5,
  fps = 30,
  format = 'mp4_full',
  includeSfx = true,
  clipName = '',
  outputDir = CAPCUT_CLIPS_DIR,
  onProgress = () => {},
} = {}) {
  const width = 1920;
  const height = 1080;
  const safeFps = Number(fps) === 60 ? 60 : 30;
  const safeDurSec = Math.max(2.0, Math.min(12.0, Number(durationSec) || 4.5));
  const durationMs = Math.round(safeDurSec * 1000);
  const totalFrames = Math.ceil(safeDurSec * safeFps);
  const deltaMs = 1000 / safeFps;

  const isOverlay = format === 'capcut_overlay';
  const isChroma = format === 'chroma_green';
  const ext = isOverlay ? '.mov' : '.mp4';
  const formatTag = isOverlay ? 'prores4444' : isChroma ? 'chroma' : 'full';

  const safeSlug = String(clipName || `${template}_${formatTag}_${Date.now().toString().slice(-6)}`)
    .trim()
    .toLowerCase()
    .replace(/\.(mp4|mov)$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

  await fs.mkdir(outputDir, { recursive: true });
  const fileName = `${safeSlug}${ext}`;
  const finalPath = path.join(outputDir, fileName);
  const rawVideoPath = includeSfx ? path.join(outputDir, `${safeSlug}.silent${ext}`) : finalPath;
  const previewName = `${safeSlug}.preview.png`;
  const previewPath = path.join(outputDir, previewName);
  const metaPath = path.join(outputDir, `${safeSlug}.meta.json`);

  const { server, port } = await startGraphicsServer();
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LINUX_ARGS,
    });

    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => {
      console.error(`\n[CapCut Klip Browser Hatasi] ${err.message}`);
    });

    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__V2_GRAPHICS_READY__ === true, { timeout: 15000 });
    await ensureLocalFontsLoaded(page);

    // Preload any referenced logos
    const logoIds = new Set();
    if (Array.isArray(props.items)) {
      for (const it of props.items) {
        if (it.logo || it.brand) logoIds.add(String(it.logo || it.brand).toLowerCase());
      }
    }
    if (props.left?.logo) logoIds.add(String(props.left.logo).toLowerCase());
    if (props.right?.logo) logoIds.add(String(props.right.logo).toLowerCase());
    if (logoIds.size > 0) {
      await page.evaluate((ids) => window.preloadLogos?.(ids), Array.from(logoIds));
    }

    const rawDocImg = props.image || props.imagePath;
    if (rawDocImg) {
      const rawImg = String(rawDocImg).replace(/\\/g, '/');
      const imgUrl =
        rawImg.startsWith('http://') || rawImg.startsWith('https://') || rawImg.startsWith('/')
          ? rawImg
          : rawImg.startsWith('assets/')
            ? `/${rawImg}`
            : `/assets/${rawImg}`;
      await page.evaluate(
        ({ key, url }) => window.preloadImages?.([{ key, url }]),
        { key: rawDocImg, url: imgUrl }
      );
    }

    if (props.mascot?.pose && props.mascot.pose !== 'none') {
      await page.evaluate((poses) => window.preloadMascots?.(poses), [props.mascot.pose]);
    }

    const effectiveProps = {
      ...props,
      transparent: isOverlay,
      chromaGreen: isChroma,
      backgroundMode: format,
    };

    const startTime = Date.now();
    console.log(
      `[CapCut Klip] Uretiliyor: ${fileName} [${template}, ${formatTag}, ${safeDurSec}s @ ${safeFps}fps, ${totalFrames} kare]`
    );

    const encoder = createClipEncoder({
      outputPath: rawVideoPath,
      fps: safeFps,
      transparent: isOverlay,
      codecMode: isOverlay ? 'prores_4444' : 'h264',
    });

    const previewFrameIdx = Math.min(totalFrames - 1, Math.round(totalFrames * 0.78));

    for (let f = 0; f < totalFrames; f++) {
      const currentMs = f * deltaMs;
      await page.evaluate(
        ({ tpl, p, ms, dur }) => window.renderGraphic(tpl, p, ms, dur),
        { tpl: template, p: effectiveProps, ms: currentMs, dur: durationMs }
      );
      const pngBuf = await page.screenshot({ type: 'png', omitBackground: isOverlay });
      if (f === previewFrameIdx) {
        await fs.writeFile(previewPath, pngBuf);
      }
      await encoder.writeFrame(pngBuf);

      if ((f + 1) % 10 === 0 || f + 1 === totalFrames) {
        onProgress({
          frame: f + 1,
          totalFrames,
          pct: Math.round(((f + 1) / totalFrames) * 100),
        });
      }
    }

    await encoder.finish();

    let sfxCount = 0;
    if (includeSfx) {
      console.log('[CapCut Klip] Vuruslu SFX sesleri klibe gomuluyor...');
      const cues = buildTemplateSfxCues(template, effectiveProps, safeDurSec);
      sfxCount = await muxEmbeddedSfx({
        videoPath: rawVideoPath,
        outputPath: finalPath,
        cues,
        durationSec: safeDurSec,
        isMov: isOverlay,
      });
    }

    const st = await fs.stat(finalPath);
    const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
    const meta = {
      fileName,
      baseName: safeSlug,
      template,
      format,
      durationSec: safeDurSec,
      fps: safeFps,
      includeSfx: Boolean(includeSfx && sfxCount > 0),
      sfxCount,
      size: st.size,
      fileUrl: `/output/capcut_clips/${encodeURIComponent(fileName)}`,
      previewUrl: `/output/capcut_clips/${encodeURIComponent(previewName)}`,
      createdAt: new Date().toISOString(),
      elapsedSec,
    };
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');

    console.log(
      `[CapCut Klip] Hazir: ${fileName} (${(st.size / (1024 * 1024)).toFixed(2)} MB, ${sfxCount} SFX, ${elapsedSec}s)`
    );
    return { ...meta, outputPath: finalPath };
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }
}

// ============================================================================
// VOICE-SYNCED BASE TRACK RENDERER (Single Hard-Cut 16:9 Stream + -14 LUFS Voice + Beat SFX)
// ============================================================================

const BASE_TRACKS_OUT_DIR = path.join(PROJECT_ROOT, 'output', 'base_tracks');
const CACHE_DIR = path.join(PROJECT_ROOT, 'cache');

function runFfmpegArgs(args, errorPrefix = 'FFmpeg hatasi') {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('error', (err) => reject(new Error(`${errorPrefix}: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${errorPrefix} (cikis kodu ${code}):\n${stderr.slice(-700)}`));
    });
  });
}

async function isNonEmptyFile(filePath, minBytes = 32768) {
  try {
    const st = await fs.stat(filePath);
    return st.isFile() && st.size >= minBytes;
  } catch {
    return false;
  }
}

/**
 * Generates (once) and caches a seamless 4-second 1080p dark matte + 24fps film grain loop clip
 * so broll_placeholder scenes in Base Tracks slice via FFmpeg in milliseconds without Playwright.
 */
async function ensurePlaceholderLoopClip({ fps = 30, page }) {
  const safeFps = Number(fps) === 60 ? 60 : 30;
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, `placeholder_loop_1080p${safeFps}.mp4`);

  if (await isNonEmptyFile(cachePath, 32768)) {
    return { cachePath, cached: true };
  }

  const loopDurSec = 4.0;
  const loopDurMs = loopDurSec * 1000;
  const totalFrames = Math.round(loopDurSec * safeFps);
  const deltaMs = 1000 / safeFps;

  console.log(
    `[Ana Video] Ilk seferlik 4s koyu-greyn onbellek klibi uretiliyor -> cache/${path.basename(cachePath)} (${totalFrames} kare)...`
  );

  const tmpPath = `${cachePath}.tmp.mp4`;
  const encoder = createClipEncoder({
    outputPath: tmpPath,
    fps: safeFps,
    transparent: false,
    codecMode: 'h264_basetrack',
  });

  const loopProps = {
    transparent: false,
    backgroundMode: 'mp4_full',
    seamlessLoop: true,
  };

  for (let f = 0; f < totalFrames; f++) {
    const currentMs = f * deltaMs;
    await page.evaluate(
      ({ p, ms, dur }) => window.renderGraphic('broll_placeholder', p, ms, dur),
      { p: loopProps, ms: currentMs, dur: loopDurMs }
    );
    const pngBuf = await page.screenshot({ type: 'png', omitBackground: false });
    await encoder.writeFrame(pngBuf);
  }
  await encoder.finish();
  await fs.rename(tmpPath, cachePath);

  console.log(`[Ana Video] Placeholder onbellek klibi hazir: cache/${path.basename(cachePath)}`);
  return { cachePath, cached: false };
}

async function muxVoiceAndSfx({ videoPath, voicePath, outputPath, cues = [], durationSec }) {
  const durStr = Number(durationSec).toFixed(3);
  const existingCues = [];
  for (const cue of cues) {
    const abs = path.join(SFX_DIR, cue.file);
    if (await fileExists(abs)) {
      existingCues.push({ ...cue, absPath: abs });
    }
  }

  const args = ['-y', '-i', videoPath, '-t', durStr, '-i', voicePath];
  const filterChains = [
    `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${durStr}[voice_norm]`,
  ];
  const mixInputs = ['[voice_norm]'];

  existingCues.forEach((cue, idx) => {
    args.push('-i', cue.absPath);
    const inIdx = idx + 2;
    const delayMs = Math.max(0, Math.round(cue.atSec * 1000));
    // Balance graphic SFX cleanly beneath the -14 LUFS voiceover
    const volDb = Number.isFinite(Number(cue.volumeDb)) ? Number(cue.volumeDb) - 5 : -13;
    const tag = `[sfx_${idx}]`;
    filterChains.push(
      `[${inIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${volDb}dB,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr}${tag}`
    );
    mixInputs.push(tag);
  });

  if (mixInputs.length === 1) {
    filterChains.push(`[voice_norm]atrim=duration=${durStr}[aout]`);
  } else {
    filterChains.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95,atrim=duration=${durStr}[aout]`
    );
  }

  args.push(
    '-filter_complex',
    filterChains.join(';'),
    '-map',
    '0:v:0',
    '-map',
    '[aout]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-t',
    durStr,
    '-movflags',
    '+faststart',
    outputPath
  );

  await new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('error', (err) => reject(new Error(`FFmpeg Ana Video ses miksaj hatasi: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg Ana Video cikis kodu ${code}:\n${stderr.slice(-700)}`));
    });
  });

  if (videoPath !== outputPath) {
    await fs.unlink(videoPath).catch(() => {});
  }
  return existingCues.length;
}

/**
 * Renders a single continuous, hard-cut, frame-exact 1920x1080 CapCut Base Track MP4
 * synchronized to the user's voiceover (-14 LUFS) with per-sentence graphics and beat-synced SFX.
 */
export async function renderBaseTrackVideo({
  project,
  fps = 30,
  enableSfx = undefined,
  includeSfx = undefined,
  showProgressStrip = false,
  maxDurationSec = null,
  outputName = '',
  outputDir = BASE_TRACKS_OUT_DIR,
  onProgress = () => {},
} = {}) {
  const sfxEnabled = enableSfx === true || (enableSfx === undefined && includeSfx === true);
  if (!project || !project.voicePath) {
    throw new Error('Ana video uretimi icin ses dosyasi (voicePath) gerekli.');
  }

  const absVoicePath = path.isAbsolute(project.voicePath)
    ? project.voicePath
    : path.resolve(PROJECT_ROOT, project.voicePath);
  if (!(await fileExists(absVoicePath))) {
    throw new Error(`Ses dosyasi bulunamadi: ${project.voicePath}`);
  }

  const width = 1920;
  const height = 1080;
  const safeFps = Number(fps) === 60 ? 60 : 30;
  const fullDurationSec = Math.max(1.5, Number(project.durationSec) || 5);
  const parsedMaxDur = Number(maxDurationSec);
  const isTestCap = Number.isFinite(parsedMaxDur) && parsedMaxDur >= 1.5 && parsedMaxDur < fullDurationSec - 0.05;
  const totalDurationSec = isTestCap ? Number(parsedMaxDur.toFixed(3)) : fullDurationSec;
  const totalFrames = Math.max(1, Math.round(totalDurationSec * safeFps));
  const exactTotalDurSec = totalFrames / safeFps;

  const sourceScenes = Array.isArray(project.scenes) && project.scenes.length > 0
    ? project.scenes
    : [
        {
          id: 'scene_01',
          startSec: 0,
          endSec: fullDurationSec,
          durationSec: fullDurationSec,
          template: 'broll_placeholder',
          props: {},
        },
      ];

  let rawScenes = sourceScenes;
  if (isTestCap) {
    const kept = sourceScenes.filter((s, idx) => idx === 0 || (Number(s.startSec) || 0) < totalDurationSec - 0.15);
    rawScenes = kept.length > 0 ? kept : [sourceScenes[0]];
  }

  // Guarantee contiguous frame-exact boundaries with zero black gaps
  const scenes = rawScenes.map((s, idx) => {
    const startSec = Math.max(0, Math.min(totalDurationSec - 0.2, Number(s.startSec) || 0));
    const isLast = idx === rawScenes.length - 1;
    const rawEnd = Number(s.endSec ?? startSec + (Number(s.durationSec) || 1));
    const endSec = isLast
      ? totalDurationSec
      : Math.max(startSec + 0.2, Math.min(totalDurationSec - 0.1, rawEnd));
    const durationSec = Math.max(0.2, endSec - startSec);
    const trimmedWords =
      isTestCap && Array.isArray(s.words)
        ? s.words.filter((w) => Number(w?.t ?? 0) <= durationSec + 0.05)
        : s.words;
    return {
      ...s,
      ...(trimmedWords !== undefined ? { words: trimmedWords } : {}),
      startSec,
      endSec,
      durationSec,
      template: s.template || 'broll_placeholder',
      props: s.props && typeof s.props === 'object' ? s.props : {},
    };
  });

  const baseSlug = String(outputName || project.id || `basetrack_${Date.now().toString().slice(-6)}`)
    .trim()
    .toLowerCase()
    .replace(/\.mp4$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, isTestCap ? 52 : 64);
  const testSuffix = `_test${Math.round(totalDurationSec)}s`;
  const safeSlug =
    isTestCap && !/_test\d+s$/i.test(baseSlug) ? `${baseSlug}${testSuffix}` : baseSlug;

  await fs.mkdir(outputDir, { recursive: true });
  const fileName = `${safeSlug}.mp4`;
  const finalPath = path.join(outputDir, fileName);
  const silentVideoPath = path.join(outputDir, `${safeSlug}.silent.mp4`);
  const previewName = `${safeSlug}.preview.png`;
  const previewPath = path.join(outputDir, previewName);
  const metaPath = path.join(outputDir, `${safeSlug}.meta.json`);
  const tmpDir = path.join(outputDir, `_bt_tmp_${safeSlug}_${Date.now()}`);
  await fs.mkdir(tmpDir, { recursive: true });

  // CRITICAL: Cumulative telescoping integer frame math -> sum(segFrames) === totalFrames (ZERO Whisper drift!)
  let cursorFrame = 0;
  const frameScenes = scenes.map((sc, idx) => {
    const isLast = idx === scenes.length - 1;
    const startFrame = cursorFrame;
    const remainingAfter = scenes.length - 1 - idx;
    const targetEndFrame = isLast ? totalFrames : Math.round(sc.endSec * safeFps);
    const endFrame = isLast
      ? totalFrames
      : Math.max(startFrame + 1, Math.min(totalFrames - remainingAfter, targetEndFrame));
    const segFrames = Math.max(1, endFrame - startFrame);
    cursorFrame = endFrame;
    return {
      ...sc,
      idx,
      startFrame,
      endFrame,
      segFrames,
      exactStartSec: startFrame / safeFps,
      exactDurSec: segFrames / safeFps,
    };
  });

  const graphicScenes = frameScenes.filter((s) => s.template !== 'broll_placeholder');
  const placeholderScenes = frameScenes.filter((s) => s.template === 'broll_placeholder');
  const graphicCount = graphicScenes.length;
  const cacheLoopTarget = path.join(CACHE_DIR, `placeholder_loop_1080p${safeFps}.mp4`);
  const placeholderCacheReady = await isNonEmptyFile(cacheLoopTarget, 32768);
  const needsBrowser = graphicCount > 0 || (placeholderScenes.length > 0 && !placeholderCacheReady);

  const configuredConcurrency = getRenderConcurrency();
  const workerCount = needsBrowser
    ? Math.max(1, Math.min(configuredConcurrency, Math.max(1, graphicCount)))
    : Math.max(1, Math.min(configuredConcurrency, frameScenes.length));

  let server = null;
  let browser = null;
  let context = null;
  const workerPages = [];
  const activeEncoders = new Set();

  try {
    // Collect shared preload assets once for all parallel Playwright worker pages
    const logoIds = new Set();
    const mascotPoses = new Set();
    const imageSpecs = [];
    for (const sc of graphicScenes) {
      const p = sc.props || {};
      if (p.mascot?.pose && p.mascot.pose !== 'none') {
        mascotPoses.add(String(p.mascot.pose).toLowerCase());
      }
      if (Array.isArray(p.items)) {
        for (const it of p.items) {
          if (it.logo || it.brand) logoIds.add(String(it.logo || it.brand).toLowerCase());
        }
      }
      if (p.left?.logo) logoIds.add(String(p.left.logo).toLowerCase());
      if (p.right?.logo) logoIds.add(String(p.right.logo).toLowerCase());
      const rawDocImg = p.image || p.imagePath;
      if (rawDocImg) {
        const rawImg = String(rawDocImg).replace(/\\/g, '/');
        const imgUrl =
          rawImg.startsWith('http://') || rawImg.startsWith('https://') || rawImg.startsWith('/')
            ? rawImg
            : rawImg.startsWith('assets/')
              ? `/${rawImg}`
              : `/assets/${rawImg}`;
        imageSpecs.push({ key: rawDocImg, url: imgUrl });
      }
    }
    const logoList = Array.from(logoIds);
    const mascotList = Array.from(mascotPoses);

    if (needsBrowser) {
      const srv = await startGraphicsServer();
      server = srv.server;
      browser = await chromium.launch({
        headless: true,
        args: CHROMIUM_LINUX_ARGS,
      });

      context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
      });

      const pageUrl = `http://127.0.0.1:${srv.port}/`;
      const createdPages = await Promise.all(
        Array.from({ length: workerCount }, async (_, wIdx) => {
          const p = await context.newPage();
          p.on('pageerror', (err) => {
            console.error(`\n[Ana Video Worker #${wIdx + 1} Browser Hatasi] ${err.message}`);
          });
          await p.goto(pageUrl, { waitUntil: 'domcontentloaded' });
          await p.waitForFunction(() => window.__V2_GRAPHICS_READY__ === true, { timeout: 15000 });
          await ensureLocalFontsLoaded(p);
          if (logoList.length > 0) {
            await p.evaluate((ids) => window.preloadLogos?.(ids), logoList);
          }
          if (imageSpecs.length > 0) {
            await p.evaluate((imgs) => window.preloadImages?.(imgs), imageSpecs);
          }
          if (mascotList.length > 0) {
            await p.evaluate((poses) => window.preloadMascots?.(poses), mascotList);
          }
          return p;
        })
      );
      workerPages.push(...createdPages);
    }

    let placeholderLoopPath = null;
    if (placeholderScenes.length > 0) {
      const loopInfo = await ensurePlaceholderLoopClip({ fps: safeFps, page: workerPages[0] || null });
      placeholderLoopPath = loopInfo.cachePath;
    }

    const startTime = Date.now();
    console.log(
      `[Ana Video] Paralel render (${workerCount} worker): ${fileName} [${frameScenes.length} sahne: ${graphicCount} grafik + ${placeholderScenes.length} placeholder, ${totalFrames} kare @ ${safeFps}fps]`
    );

    const segmentPaths = new Array(frameScenes.length);
    let completedFrames = 0;
    let completedScenes = 0;
    let previewCaptured = false;
    const firstGraphicIdx = frameScenes.findIndex((s) => s.template !== 'broll_placeholder');

    const emitTelemetry = () => {
      const elapsedSec = Math.max(0.1, (Date.now() - startTime) / 1000);
      const avgFps = Number((completedFrames / elapsedSec).toFixed(1));
      onProgress({
        frame: Math.min(totalFrames, completedFrames),
        totalFrames,
        pct: Math.min(99, Math.round((completedFrames / totalFrames) * 100)),
        sceneIdx: completedScenes,
        sceneCount: frameScenes.length,
        avgFps,
        elapsedSec: Number(elapsedSec.toFixed(1)),
        workers: workerCount,
      });
    };

    const renderSingleScene = async (sc, workerPage) => {
      const idx = sc.idx;
      const segPath = path.join(tmpDir, `seg_${String(idx + 1).padStart(3, '0')}.mp4`);
      segmentPaths[idx] = segPath;

      if (sc.template === 'broll_placeholder') {
        await runFfmpegArgs(
          [
            '-y',
            '-stream_loop',
            '-1',
            '-i',
            placeholderLoopPath,
            '-t',
            sc.exactDurSec.toFixed(4),
            '-frames:v',
            String(sc.segFrames),
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '20',
            '-maxrate',
            '8M',
            '-bufsize',
            '16M',
            '-pix_fmt',
            'yuv420p',
            '-r',
            String(safeFps),
            '-video_track_timescale',
            '15360',
            '-an',
            segPath,
          ],
          `FFmpeg placeholder kesim hatasi (${sc.id})`
        );
        completedFrames += sc.segFrames;
        completedScenes++;
        emitTelemetry();
        return;
      }

      // Fast direct JPEG->FFmpeg stdin pipe (zero per-frame disk PNG I/O, ~6-8x faster capture)
      const encoder = createClipEncoder({
        outputPath: segPath,
        fps: safeFps,
        transparent: false,
        codecMode: 'h264_basetrack',
        inputCodec: 'mjpeg',
      });
      activeEncoders.add(encoder);

      try {
        const sceneDurMs = Math.max(200, sc.exactDurSec * 1000);
        const deltaMs = 1000 / safeFps;
        const capturePreviewHere = !previewCaptured && idx === firstGraphicIdx;
        const previewLocalFrame = Math.min(sc.segFrames - 1, Math.round(sc.segFrames * 0.6));
        const effectiveProps = {
          ...sc.props,
          _sceneSeedKey: `${sc.id}|${sc.template}|${idx}`,
          _sceneIndex: idx,
          _totalScenes: scenes.length,
          _lang: project.uiLang || project.directorMeta?.lang || '',
          _tone: project.directorMeta?.resolvedTone || project.tone || '',
          _sceneWords: Array.isArray(sc.words) ? sc.words : [],
          showProgressStrip: Boolean(showProgressStrip),
          _sceneStartSec: sc.startSec,
          _totalDurationSec: exactTotalDurSec,
          transparent: false,
          backgroundMode: 'mp4_full',
        };

        for (let lf = 0; lf < sc.segFrames; lf++) {
          const localMs = lf * deltaMs;
          await workerPage.evaluate(
            ({ tpl, p, ms, dur }) => window.renderGraphic(tpl, p, ms, dur),
            { tpl: sc.template, p: effectiveProps, ms: localMs, dur: sceneDurMs }
          );
          if (capturePreviewHere && lf === previewLocalFrame && !previewCaptured) {
            previewCaptured = true;
            const thumbPng = await workerPage.screenshot({ type: 'png', omitBackground: false });
            await fs.writeFile(previewPath, thumbPng);
          }
          const jpgBuf = await workerPage.screenshot({ type: 'jpeg', quality: 95 });
          await encoder.writeFrame(jpgBuf);

          completedFrames++;
          if ((lf + 1) % 15 === 0 || lf + 1 === sc.segFrames) {
            emitTelemetry();
          }
        }

        await encoder.finish();
        completedScenes++;
        emitTelemetry();
      } catch (err) {
        encoder.abort();
        throw err;
      } finally {
        activeEncoders.delete(encoder);
      }
    };

    // Shared atomic queue pulled concurrently by all N Playwright worker pages
    let nextTaskIdx = 0;
    let firstWorkerError = null;
    const poolRunners = Array.from({ length: workerCount }, async (_, wIdx) => {
      const wPage = workerPages[wIdx] || null;
      while (!firstWorkerError) {
        const cur = nextTaskIdx++;
        if (cur >= frameScenes.length) break;
        try {
          await renderSingleScene(frameScenes[cur], wPage);
        } catch (err) {
          if (!firstWorkerError) firstWorkerError = err;
          break;
        }
      }
    });
    await Promise.all(poolRunners);
    if (firstWorkerError) throw firstWorkerError;

    if (!previewCaptured && placeholderLoopPath) {
      await runFfmpegArgs(
        ['-y', '-ss', '0.5', '-i', placeholderLoopPath, '-frames:v', '1', previewPath],
        'FFmpeg onizleme kare cikarma hatasi'
      );
    }

    // Hard-cut zero-reencode stream concatenation across all scene segments
    if (segmentPaths.length === 1) {
      await fs.rename(segmentPaths[0], silentVideoPath);
    } else {
      const concatListPath = path.join(tmpDir, 'concat.txt');
      const concatBody = segmentPaths
        .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
        .join('\n');
      await fs.writeFile(concatListPath, concatBody, 'utf-8');
      await runFfmpegArgs(
        [
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          concatListPath,
          '-c:v',
          'copy',
          silentVideoPath,
        ],
        'FFmpeg sahne birlestirme hatasi'
      );
    }

    // Collect timeline-aligned beat SFX ONLY when explicitly enabled (enableSfx === true; default false = clean audio)
    const timelineCues = [];
    if (sfxEnabled) {
      for (const sc of frameScenes) {
        if (sc.template === 'broll_placeholder') continue;
        const localCues = buildTemplateSfxCues(sc.template, sc.props, sc.exactDurSec);
        for (const c of localCues) {
          const globalAt = Number((sc.exactStartSec + c.atSec).toFixed(3));
          if (globalAt < exactTotalDurSec - 0.1) {
            timelineCues.push({ ...c, atSec: globalAt });
          }
        }
      }
    }

    console.log(
      sfxEnabled
        ? `[Ana Video] Ses (-14 LUFS) + ${timelineCues.length} SFX miksleniyor...`
        : `[Ana Video] Temiz konusma sesi (-14 LUFS, 0 SFX) birlestiriliyor...`
    );
    const sfxCount = await muxVoiceAndSfx({
      videoPath: silentVideoPath,
      voicePath: absVoicePath,
      outputPath: finalPath,
      cues: timelineCues,
      durationSec: exactTotalDurSec,
    });

    const st = await fs.stat(finalPath);
    const elapsedSec = Number(((Date.now() - startTime) / 1000).toFixed(1));
    const avgFps = Number((totalFrames / Math.max(0.1, elapsedSec)).toFixed(1));
    const meta = {
      fileName,
      baseName: safeSlug,
      projectId: project.id,
      title: project.title || safeSlug,
      durationSec: Number(exactTotalDurSec.toFixed(3)),
      fullDurationSec: Number(fullDurationSec.toFixed(3)),
      isTestRender: isTestCap,
      maxDurationSec: isTestCap ? Number(totalDurationSec.toFixed(3)) : null,
      fps: safeFps,
      totalFrames,
      sceneCount: frameScenes.length,
      graphicCount,
      enableSfx: Boolean(sfxEnabled && sfxCount > 0),
      includeSfx: Boolean(sfxEnabled && sfxCount > 0),
      sfxCount,
      size: st.size,
      fileUrl: `/output/base_tracks/${encodeURIComponent(fileName)}`,
      previewUrl: `/output/base_tracks/${encodeURIComponent(previewName)}`,
      createdAt: new Date().toISOString(),
      elapsedSec,
      avgFps,
      workers: workerCount,
    };
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
    await fs.writeFile(
      path.join(outputDir, `${safeSlug}_edit-guide.md`),
      buildEditGuideMarkdown({ ...project, scenes: frameScenes }),
      'utf-8'
    ).catch(() => {});
    await fs.writeFile(
      path.join(outputDir, `${safeSlug}_edit-guide.srt`),
      buildEditGuideSrt({ ...project, scenes: frameScenes }),
      'utf-8'
    ).catch(() => {});

    console.log(
      `[Ana Video] Hazir: ${fileName} (${(st.size / (1024 * 1024)).toFixed(2)} MB, ${frameScenes.length} sahne, ${totalFrames} kare, ${elapsedSec}s, ${avgFps} FPS · ${workerCount} worker)`
    );
    return { ...meta, outputPath: finalPath };
  } finally {
    for (const enc of activeEncoders) {
      enc.abort();
    }
    activeEncoders.clear();
    await Promise.all(workerPages.map((p) => p.close().catch(() => {})));
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (server) await new Promise((resolve) => server.close(resolve));
    await fs.unlink(silentVideoPath).catch(() => {});
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ============================================================================
// V3.7 WARM SINGLE-FRAME LIVE PREVIEW RUNNER (POST /api/v2/preview-frame)
// ============================================================================
let _previewState = {
  server: null,
  port: 0,
  browser: null,
  context: null,
  page: null,
  idleTimer: null,
  readyPromise: null,
};
let _previewQueue = Promise.resolve();
const PREVIEW_IDLE_TTL_MS = 5 * 60 * 1000;

export async function closePreviewRunner() {
  if (_previewState.idleTimer) {
    clearTimeout(_previewState.idleTimer);
    _previewState.idleTimer = null;
  }
  const { page, context, browser, server } = _previewState;
  _previewState = { server: null, port: 0, browser: null, context: null, page: null, idleTimer: null, readyPromise: null };
  if (page) await page.close().catch(() => {});
  if (context) await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
}

async function ensurePreviewPage() {
  if (_previewState.page && !_previewState.page.isClosed() && _previewState.browser?.isConnected()) {
    return _previewState.page;
  }
  if (_previewState.readyPromise) return _previewState.readyPromise;

  const initPromise = (async () => {
    await closePreviewRunner();
    const { server, port } = await startGraphicsServer();
    const browser = await chromium.launch({ headless: true, args: CHROMIUM_LINUX_ARGS });
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', (err) => {
      console.error(`[Preview Frame Browser Hatasi] ${err.message}`);
    });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__V2_GRAPHICS_READY__ === true, { timeout: 15000 });
    await ensureLocalFontsLoaded(page);
    _previewState = { server, port, browser, context, page, idleTimer: null, readyPromise: null };
    return page;
  })();
  _previewState.readyPromise = initPromise;

  try {
    return await initPromise;
  } catch (err) {
    _previewState.readyPromise = null;
    await closePreviewRunner();
    throw err;
  }
}

function bumpPreviewIdleTimer() {
  if (_previewState.idleTimer) clearTimeout(_previewState.idleTimer);
  _previewState.idleTimer = setTimeout(() => {
    closePreviewRunner().catch(() => {});
  }, PREVIEW_IDLE_TTL_MS);
  if (typeof _previewState.idleTimer.unref === 'function') {
    _previewState.idleTimer.unref();
  }
}

/**
 * Renders a single 16:9 preview frame of any V2 template/scene using a warm lazy Playwright page (~150-350ms).
 * Supports JPEG (default, fast) and PNG (lossless / transparent).
 */
export function renderSinglePreviewFrame({
  template = 'kinetic_beat',
  props = {},
  durationSec = 4.5,
  timeRatio = 0.65,
  format = 'jpeg',
  sceneIndex = 0,
  lang = '',
  tone = '',
  words = [],
} = {}) {
  const run = async () => {
    const t0 = Date.now();
    const page = await ensurePreviewPage();
    bumpPreviewIdleTimer();

    const safeProps = props && typeof props === 'object' ? { ...props } : {};
    const safeDurSec = Math.max(0.6, Math.min(30, Number(durationSec) || 4.5));
    const safeRatio = Math.max(0, Math.min(1, Number.isFinite(Number(timeRatio)) ? Number(timeRatio) : 0.65));
    const durMs = Math.round(safeDurSec * 1000);
    const ms = Math.round(durMs * safeRatio);
    const isPng = String(format || 'jpeg').toLowerCase() === 'png';
    const isTransparent = Boolean(safeProps.transparent || safeProps.backgroundMode === 'capcut_overlay');

    // Preload any referenced logos or mascot pose
    const logoIds = new Set();
    if (Array.isArray(safeProps.items)) {
      for (const it of safeProps.items) {
        if (it?.logo || it?.brand) logoIds.add(String(it.logo || it.brand).toLowerCase());
      }
    }
    if (safeProps.left?.logo) logoIds.add(String(safeProps.left.logo).toLowerCase());
    if (safeProps.right?.logo) logoIds.add(String(safeProps.right.logo).toLowerCase());
    if (logoIds.size > 0) {
      await page.evaluate((ids) => window.preloadLogos?.(ids), Array.from(logoIds));
    }
    if (safeProps.mascot?.pose && safeProps.mascot.pose !== 'none') {
      await page.evaluate((poses) => window.preloadMascots?.(poses), [safeProps.mascot.pose]);
    }

    const effectiveProps = {
      ...safeProps,
      _sceneSeedKey: safeProps._sceneSeedKey || `preview|${template}|${safeProps.sceneId || ''}|${sceneIndex}`,
      _sceneIndex: Number(sceneIndex) || 0,
      _lang: safeProps._lang || safeProps.lang || lang || '',
      _tone: safeProps._tone || safeProps.tone || tone || '',
      _sceneWords: Array.isArray(words) ? words : [],
      transparent: isTransparent,
      backgroundMode: isTransparent ? 'capcut_overlay' : safeProps.backgroundMode || 'mp4_full',
    };

    await page.evaluate(
      ({ tpl, p, m, d }) => window.renderGraphic(tpl, p, m, d),
      { tpl: String(template || 'kinetic_beat'), p: effectiveProps, m: ms, d: durMs }
    );

    const buffer = isPng || isTransparent
      ? await page.screenshot({ type: 'png', omitBackground: isTransparent })
      : await page.screenshot({ type: 'jpeg', quality: 86 });

    const mimeType = isPng || isTransparent ? 'image/png' : 'image/jpeg';
    return {
      buffer,
      mimeType,
      elapsedMs: Date.now() - t0,
      width: 1920,
      height: 1080,
    };
  };

  const next = _previewQueue.then(run, run);
  _previewQueue = next.catch(() => {});
  return next;
}
