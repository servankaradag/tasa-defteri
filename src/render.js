import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { captureFrames } from './services/capture.js';
import { generateAudio, resolveEpisodePaths } from './services/elevenlabs.js';
import { getAudioDurationSec, stitchVideo } from './services/stitcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const FPS = 30;
const OUTRO_MS = 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/**
 * Starts a minimal local static HTTP server serving template, data, and output directories.
 */
function startStaticServer(port = 0) {
  const templateDir = path.join(PROJECT_ROOT, 'src', 'template');

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(reqUrl.pathname);

      if (pathname === '/') {
        pathname = '/index.html';
      }

      let targetPath;
      if (pathname.startsWith('/data/')) {
        targetPath = path.join(PROJECT_ROOT, pathname.slice(1));
      } else if (pathname.startsWith('/output/')) {
        targetPath = path.join(PROJECT_ROOT, pathname.slice(1));
      } else {
        targetPath = path.join(templateDir, pathname.slice(1));
      }

      const resolved = path.resolve(targetPath);
      if (!resolved.startsWith(PROJECT_ROOT)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const data = await fs.readFile(resolved);
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('Not Found');
      } else {
        res.writeHead(500);
        res.end(`Server Error: ${err.message}`);
      }
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function alignmentMatchesScript(scriptPath, alignmentPath) {
  try {
    const [scriptRaw, alignRaw] = await Promise.all([
      fs.readFile(scriptPath, 'utf-8'),
      fs.readFile(alignmentPath, 'utf-8'),
    ]);
    const scriptTokens = (JSON.parse(scriptRaw).script || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.toLowerCase().replace(/[.,!?;:'"()…-]/g, ''));
    const alignTokens = JSON.parse(alignRaw).map((w) =>
      String(w.word || '')
        .toLowerCase()
        .replace(/[.,!?;:'"()…-]/g, '')
    );

    if (!scriptTokens.length || !alignTokens.length) return false;
    return (
      scriptTokens[0] === alignTokens[0] &&
      scriptTokens[scriptTokens.length - 1] === alignTokens[alignTokens.length - 1] &&
      Math.abs(scriptTokens.length - alignTokens.length) <= 3
    );
  } catch {
    return false;
  }
}

async function clearFramesDir(framesDir) {
  await fs.mkdir(framesDir, { recursive: true });
  const entries = await fs.readdir(framesDir);
  await Promise.all(
    entries
      .filter((name) => name.endsWith('.png'))
      .map((name) => fs.unlink(path.join(framesDir, name)))
  );
}

function renderProgressBar(current, total, width = 24) {
  const ratio = Math.min(1, current / Math.max(1, total));
  const filled = Math.round(ratio * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  const pct = Math.round(ratio * 100);
  process.stdout.write(`\r[Render] [${bar}] ${String(pct).padStart(3, ' ')}% (${current}/${total} kare)`);
}

function openBrowserUrl(url) {
  if (process.platform === 'win32') {
    exec(`cmd /c start "" "${url}"`, () => {});
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`, () => {});
  } else {
    exec(`xdg-open "${url}"`, () => {});
  }
}

function parseEpisodeArg(args) {
  const idx = args.indexOf('--episode');
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1].trim();
  }
  return null;
}

async function resolveActiveContext(requestedEpisodeId) {
  if (requestedEpisodeId) {
    const resolved = resolveEpisodePaths(requestedEpisodeId);
    return {
      episodeId: resolved.episodeId,
      scriptPath: resolved.scriptPath,
      episodeOutputDir: resolved.outputDir,
    };
  }

  const defaultEp = resolveEpisodePaths('episode_01');
  if (await fileExists(defaultEp.scriptPath)) {
    return {
      episodeId: 'episode_01',
      scriptPath: defaultEp.scriptPath,
      episodeOutputDir: defaultEp.outputDir,
    };
  }

  const legacy = resolveEpisodePaths(null);
  return {
    episodeId: 'final_video',
    scriptPath: legacy.scriptPath,
    episodeOutputDir: legacy.outputDir,
  };
}

async function ensureSyncedAudio({ episodeId, scriptPath, episodeOutputDir, forceFresh = false }) {
  const audioPath = path.join(episodeOutputDir, 'audio.mp3');
  const alignmentPath = path.join(episodeOutputDir, 'alignment.json');

  const ready =
    !forceFresh &&
    (await fileExists(audioPath)) &&
    (await fileExists(alignmentPath)) &&
    (await alignmentMatchesScript(scriptPath, alignmentPath));

  if (!ready) {
    await generateAudio({
      episodeId: episodeId === 'final_video' ? null : episodeId,
      scriptPath,
      outputDir: episodeOutputDir,
    });
  }

  return { audioPath, alignmentPath };
}

async function runPreview(args) {
  const ctx = await resolveActiveContext(parseEpisodeArg(args));
  await ensureSyncedAudio({ ...ctx, forceFresh: false });

  const desiredPort = Number(process.env.PORT) || 3000;
  const { server, port } = await startStaticServer(desiredPort);
  const query = ctx.episodeId !== 'final_video' ? `?episode=${encodeURIComponent(ctx.episodeId)}` : '';
  const url = `http://localhost:${port}/${query}`;

  console.log(`\n[Preview] Tasa Defteri onizleme sunucusu aktif: ${url}`);
  console.log('[Preview] Durdurmak icin Ctrl+C kullanin.\n');

  if (!args.includes('--no-open')) {
    openBrowserUrl(url);
  }

  const shutdown = () => {
    console.log('\n[Preview] Sunucu kapatiliyor...');
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function runBuild(args) {
  const ctx = await resolveActiveContext(parseEpisodeArg(args));
  const { audioPath, alignmentPath } = await ensureSyncedAudio({
    ...ctx,
    forceFresh: args.includes('--fresh-audio'),
  });

  const videosDir = path.join(PROJECT_ROOT, 'output', 'videos');
  await fs.mkdir(videosDir, { recursive: true });

  const framesDir = path.join(PROJECT_ROOT, 'output', 'frames', ctx.episodeId);
  const finalVideoPath = path.join(videosDir, `${ctx.episodeId}.mp4`);

  const scriptRaw = await fs.readFile(ctx.scriptPath, 'utf-8');
  const scriptData = JSON.parse(scriptRaw);
  const alignmentRaw = await fs.readFile(alignmentPath, 'utf-8');
  const words = JSON.parse(alignmentRaw);

  const lastWordEndMs =
    words.length > 0 ? Math.ceil(words[words.length - 1].end * 1000) : 18000;

  const audioSec = await getAudioDurationSec(audioPath);
  const audioDurationMs = audioSec ? Math.ceil(audioSec * 1000) : lastWordEndMs;
  const totalDurationMs = Math.max(lastWordEndMs, audioDurationMs) + OUTRO_MS;

  const totalFrames = Math.ceil((totalDurationMs / 1000) * FPS);

  console.log(
    `[Render] Bolum: ${ctx.episodeId} | Toplam sure: ${(totalDurationMs / 1000).toFixed(2)}s (${totalFrames} kare @ ${FPS} FPS)`
  );

  await clearFramesDir(framesDir);

  const { server, port } = await startStaticServer(0);
  const epParam = ctx.episodeId !== 'final_video' ? `&episode=${encodeURIComponent(ctx.episodeId)}` : '';
  const targetUrl = `http://127.0.0.1:${port}/?render=1${epParam}`;

  try {
    console.log('[Render] Kareler yakalaniyor (Headless Chromium)...');
    const { elapsedSec } = await captureFrames({
      url: targetUrl,
      framesDir,
      totalFrames,
      fps: FPS,
      onProgress: (current, total) => renderProgressBar(current, total),
    });

    console.log(`\n[Render] ${totalFrames} kare ${elapsedSec}s icinde yakalandi.`);

    await stitchVideo({
      framesDir,
      audioPath,
      outputPath: finalVideoPath,
      fps: FPS,
      totalFrames,
      trackId: scriptData.trackId || '',
    });

    if (!args.includes('--keep-frames')) {
      await clearFramesDir(framesDir);
      console.log('[Temizlik] Gecici kare dosyalari temizlendi.');
    }

    console.log(`\n[Tamamlandi] Final video uretildi: ${finalVideoPath}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--preview')) {
    await runPreview(args);
  } else {
    await runBuild(args);
  }
}

main().catch((err) => {
  console.error('\n[Render Hatasi]', err);
  process.exitCode = 1;
});
