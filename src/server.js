import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createRenderQueue } from './services/queue.js';
import {
  executePublishJob,
  getAllSocialStatuses,
  readScheduleQueue,
  startSocialScheduler,
  writeScheduleQueue,
} from './services/social/scheduler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const PORT = Number(process.env.ADMIN_PORT) || 3001;
const EPISODES_DIR = path.join(PROJECT_ROOT, 'data', 'episodes');
const LEGACY_SCRIPT_PATH = path.join(PROJECT_ROOT, 'data', 'script.json');
const TRACKS_PATH = path.join(PROJECT_ROOT, 'data', 'tracks.json');
const SCHEDULE_PATH = path.join(PROJECT_ROOT, 'data', 'schedule.json');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'output');
const VIDEOS_DIR = path.join(OUTPUT_DIR, 'videos');
const DEFAULT_VIDEO_PATH = path.join(VIDEOS_DIR, 'episode_01.mp4');
const AUDIO_DIR = path.join(PROJECT_ROOT, 'assets', 'audio');
const ADMIN_HTML_PATH = path.join(__dirname, 'admin', 'index.html');

fs.mkdirSync(EPISODES_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Static media routes with HTTP range support for MP4/MP3 playback
app.use('/output', express.static(OUTPUT_DIR));
app.use('/assets/audio', express.static(AUDIO_DIR));

const sseClients = new Set();
const logHistory = [];
const MAX_LOG_HISTORY = 300;
const tempMediaTokens = new Map();

function broadcast(event) {
  if (event.type === 'log' || event.type === 'error' || event.type === 'stderr') {
    logHistory.push(event);
    if (logHistory.length > MAX_LOG_HISTORY) {
      logHistory.shift();
    }
  }
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

function sanitizeEpisodeId(rawId) {
  const cleaned = String(rawId || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned;
}

function getEpisodeVideoStats(episodeId) {
  const videoPath = path.join(VIDEOS_DIR, `${episodeId}.mp4`);
  if (!fs.existsSync(videoPath)) {
    return {
      hasVideo: false,
      videoUrl: null,
      videoSize: 0,
      videoModifiedAt: null,
    };
  }
  const st = fs.statSync(videoPath);
  return {
    hasVideo: true,
    videoUrl: `/output/videos/${encodeURIComponent(episodeId)}.mp4`,
    videoSize: st.size,
    videoModifiedAt: st.mtime.toISOString(),
  };
}

/**
 * Issues a 30-minute signed temporary download URL for Meta Graph API video ingestion.
 */
function issueTempVideoUrl(filePath, customBaseUrl = null) {
  const now = Date.now();
  for (const [tok, info] of tempMediaTokens.entries()) {
    if (info.expiresAt <= now) {
      tempMediaTokens.delete(tok);
    }
  }

  const token = crypto.randomBytes(24).toString('hex');
  const ttlMs = 30 * 60 * 1000;
  tempMediaTokens.set(token, {
    filePath,
    expiresAt: now + ttlMs,
  });

  const base = (customBaseUrl || process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${PORT}`).replace(
    /\/$/,
    ''
  );
  return {
    token,
    tempUrl: `${base}/api/media/temp-stream/${token}`,
    expiresAt: now + ttlMs,
  };
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fsp.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function listEpisodes() {
  await fsp.mkdir(EPISODES_DIR, { recursive: true });
  const files = (await fsp.readdir(EPISODES_DIR)).filter((f) => f.endsWith('.json')).sort();

  // Seed episode_01.json from legacy data/script.json if directory is empty
  if (files.length === 0 && fs.existsSync(LEGACY_SCRIPT_PATH)) {
    const legacy = await readJsonSafe(LEGACY_SCRIPT_PATH, {});
    const seeded = { ...legacy, id: 'episode_01' };
    await fsp.writeFile(
      path.join(EPISODES_DIR, 'episode_01.json'),
      JSON.stringify(seeded, null, 2),
      'utf-8'
    );
    files.push('episode_01.json');
  }

  const episodes = [];
  for (const file of files) {
    const epId = file.replace(/\.json$/i, '');
    const data = await readJsonSafe(path.join(EPISODES_DIR, file), null);
    if (!data) continue;
    episodes.push({
      ...data,
      id: epId,
      ...getEpisodeVideoStats(epId),
    });
  }
  return episodes;
}

async function saveEpisode(episodeId, incoming) {
  const safeId = sanitizeEpisodeId(episodeId);
  if (!safeId) {
    throw new Error('Gecersiz bolum kimligi.');
  }

  const epPath = path.join(EPISODES_DIR, `${safeId}.json`);
  const existing = await readJsonSafe(epPath, {});

  const updated = {
    id: safeId,
    category: String(incoming?.category ?? existing.category ?? 'ZİHİN · FELSEFE').trim(),
    trackId: String(incoming?.trackId ?? existing.trackId ?? '').trim(),
    title: String(incoming?.title ?? existing.title ?? '').trim(),
    script: String(incoming?.script ?? existing.script ?? '').trim(),
    callToAction: {
      text: String(
        incoming?.callToAction?.text ?? existing.callToAction?.text ?? 'Bunu bugün ihtiyacı olan birine gönder.'
      ).trim(),
      subtext: String(
        incoming?.callToAction?.subtext ??
          existing.callToAction?.subtext ??
          "Bugünlük bu sayfayı kapat. Yarın akşam 20.00'de yeni bir sayfada buluşuruz."
      ).trim(),
    },
  };

  await fsp.writeFile(epPath, JSON.stringify(updated, null, 2), 'utf-8');
  return {
    ...updated,
    ...getEpisodeVideoStats(safeId),
  };
}

function getNextEpisodeId(existingEpisodes) {
  let maxNum = 0;
  for (const ep of existingEpisodes) {
    const m = ep.id.match(/^episode_(\d+)$/);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  const next = String(maxNum + 1).padStart(2, '0');
  return `episode_${next}`;
}

function getDefaultScheduleForm() {
  const today = new Date().toISOString().slice(0, 10);
  return { date: today, time: '20:00' };
}

const renderQueue = createRenderQueue({
  projectRoot: PROJECT_ROOT,
  videosDir: VIDEOS_DIR,
  onEvent: (ev) => broadcast(ev),
});

app.get('/', (req, res) => {
  res.sendFile(ADMIN_HTML_PATH);
});

app.get('/api/state', async (req, res) => {
  try {
    const [episodes, tracks, socialQueue] = await Promise.all([
      listEpisodes(),
      readJsonSafe(TRACKS_PATH, []),
      readScheduleQueue(SCHEDULE_PATH),
    ]);

    const requestedId = sanitizeEpisodeId(req.query.episode);
    const activeEpisode =
      episodes.find((ep) => ep.id === requestedId) || episodes[0] || null;
    const queueState = renderQueue.getState();

    res.json({
      episodes,
      activeEpisode,
      script: activeEpisode || {},
      tracks,
      schedule: getDefaultScheduleForm(),
      socialStatuses: getAllSocialStatuses(),
      socialQueue,
      queueState,
      isBuilding: queueState.isProcessing,
      ...(activeEpisode
        ? getEpisodeVideoStats(activeEpisode.id)
        : { hasVideo: false, videoUrl: null, videoSize: 0, videoModifiedAt: null }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/episodes', async (req, res) => {
  try {
    const episodes = await listEpisodes();
    res.json({ episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/episodes', async (req, res) => {
  try {
    const existing = await listEpisodes();
    const rawId = req.body?.id ? sanitizeEpisodeId(req.body.id) : getNextEpisodeId(existing);
    if (!rawId) {
      return res.status(400).json({ error: 'Gecerli bir bolum kimligi girin.' });
    }
    if (existing.some((ep) => ep.id === rawId)) {
      return res.status(409).json({ error: `"${rawId}" bolumu zaten mevcut.` });
    }

    const created = await saveEpisode(rawId, {
      category: req.body?.category || 'ZİHİN · FELSEFE',
      trackId: req.body?.trackId || '',
      title: req.body?.title || `Yeni Bölüm (${rawId})`,
      script: req.body?.script || '',
      callToAction: req.body?.callToAction,
    });

    const episodes = await listEpisodes();
    res.status(201).json({ ok: true, episode: created, episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/script', async (req, res) => {
  try {
    const episodeId = sanitizeEpisodeId(req.body?.episodeId || req.body?.scriptData?.id || 'episode_01');
    const saved = await saveEpisode(episodeId, req.body?.scriptData);
    const episodes = await listEpisodes();
    res.json({ ok: true, episode: saved, script: saved, episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/queue', (req, res) => {
  res.json(renderQueue.getState());
});

app.get('/api/logs', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write(
    `data: ${JSON.stringify({ type: 'queue_update', ...renderQueue.getState() })}\n\n`
  );
  for (const item of logHistory) {
    res.write(`data: ${JSON.stringify(item)}\n\n`);
  }

  req.on('close', () => {
    sseClients.delete(res);
  });
});

app.post('/api/generate', async (req, res) => {
  try {
    const episodeId = sanitizeEpisodeId(
      req.body?.episodeId || req.body?.scriptData?.id || 'episode_01'
    );

    const saved = req.body?.scriptData
      ? await saveEpisode(episodeId, req.body.scriptData)
      : (await listEpisodes()).find((ep) => ep.id === episodeId);

    if (!saved) {
      return res.status(404).json({ error: `Bolum bulunamadi: ${episodeId}` });
    }
    if (!saved.script?.trim()) {
      return res.status(400).json({ error: 'Senaryo metni bos olamaz.' });
    }

    const job = renderQueue.enqueue({
      episodeId: saved.id,
      title: saved.title || saved.id,
      skipAudio: req.body?.skipAudio === true,
    });

    res.status(202).json({
      queued: true,
      job,
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Social Media Distribution & Automation API Routes ---

app.get('/api/social/status', (req, res) => {
  res.json(getAllSocialStatuses());
});

app.get('/api/social/schedule', async (req, res) => {
  try {
    const items = await readScheduleQueue(SCHEDULE_PATH);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/social/schedule', async (req, res) => {
  try {
    const {
      episodeId = 'episode_01',
      date,
      time = '20:00',
      title,
      caption,
      hashtags = '',
      platforms = [],
    } = req.body || {};

    if (!Array.isArray(platforms) || platforms.length === 0) {
      return res.status(400).json({ error: 'En az bir platform secmelisiniz.' });
    }

    const safeEpId = sanitizeEpisodeId(episodeId) || 'episode_01';
    const dateStr = date || getDefaultScheduleForm().date;
    const localDate = new Date(`${dateStr}T${time}:00`);
    const scheduledIso = Number.isNaN(localDate.getTime())
      ? new Date().toISOString()
      : localDate.toISOString();

    const entry = {
      id: `sch_${Date.now()}`,
      episodeId: safeEpId,
      scheduledAt: scheduledIso,
      displayTime: `${dateStr} ${time}`,
      title: String(title || safeEpId).trim(),
      caption: String(caption || '').trim(),
      hashtags: String(hashtags || '').trim(),
      platforms,
      isScheduled: true,
      status: 'BEKLİYOR',
      results: {},
      error: null,
      createdAt: new Date().toISOString(),
    };

    const items = await readScheduleQueue(SCHEDULE_PATH);
    items.unshift(entry);
    await writeScheduleQueue(SCHEDULE_PATH, items);

    broadcast({ type: 'schedule_update', items });
    broadcast({
      type: 'log',
      text: `[Takvim] Planlandi (${safeEpId}): "${entry.title}" -> ${entry.displayTime} [${platforms.join(', ')}]`,
    });

    res.status(201).json({ ok: true, entry, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/social/publish', async (req, res) => {
  try {
    const {
      episodeId = 'episode_01',
      title,
      caption,
      hashtags = '',
      platforms = [],
    } = req.body || {};

    if (!Array.isArray(platforms) || platforms.length === 0) {
      return res.status(400).json({ error: 'En az bir platform secmelisiniz.' });
    }

    const safeEpId = sanitizeEpisodeId(episodeId) || 'episode_01';
    const videoPath = path.join(VIDEOS_DIR, `${safeEpId}.mp4`);

    if (!fs.existsSync(videoPath)) {
      return res.status(400).json({
        error: `output/videos/${safeEpId}.mp4 bulunamadi. Once bu bolum icin video uretin.`,
      });
    }

    const now = new Date();
    const displayTime = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;

    const entry = {
      id: `pub_${Date.now()}`,
      episodeId: safeEpId,
      scheduledAt: now.toISOString(),
      displayTime,
      title: String(title || safeEpId).trim(),
      caption: String(caption || '').trim(),
      hashtags: String(hashtags || '').trim(),
      platforms,
      isScheduled: false,
      status: 'YÜKLENİYOR',
      results: {},
      error: null,
      createdAt: now.toISOString(),
    };

    const items = await readScheduleQueue(SCHEDULE_PATH);
    items.unshift(entry);
    await writeScheduleQueue(SCHEDULE_PATH, items);
    broadcast({ type: 'schedule_update', items });

    res.status(202).json({ started: true, entry });

    executePublishJob({
      entry,
      schedulePath: SCHEDULE_PATH,
      videoPath,
      videosDir: VIDEOS_DIR,
      issueTempVideoUrl,
      onLog: (text) => broadcast({ type: 'log', text }),
      onScheduleUpdate: (updatedItems) =>
        broadcast({ type: 'schedule_update', items: updatedItems }),
    }).catch((err) => {
      broadcast({ type: 'error', text: `[Dağıtım Hatası] ${err.message}` });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/media/temp-stream/:token', (req, res) => {
  const { token } = req.params;
  const info = tempMediaTokens.get(token);
  if (!info) {
    return res.status(404).json({ error: 'Gecici medya tokeni gecersiz.' });
  }
  if (Date.now() > info.expiresAt) {
    tempMediaTokens.delete(token);
    return res.status(410).json({ error: 'Gecici medya baglantisinin suresi dolmus.' });
  }
  if (!fs.existsSync(info.filePath)) {
    return res.status(404).json({ error: 'Video dosyasi bulunamadi.' });
  }

  res.setHeader('Content-Type', 'video/mp4');
  res.sendFile(info.filePath);
});

startSocialScheduler({
  schedulePath: SCHEDULE_PATH,
  videoPath: DEFAULT_VIDEO_PATH,
  videosDir: VIDEOS_DIR,
  issueTempVideoUrl,
  onLog: (text) => broadcast({ type: 'log', text }),
  onScheduleUpdate: (items) => broadcast({ type: 'schedule_update', items }),
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n[Tasa Defteri Admin] VPS Coklu Bolum Paneli hazir -> http://localhost:${PORT}`);
  console.log('[Kuyruk] Sirali FIFO render iscisi aktif (concurrency: 1).');
  console.log('[Zamanlayici] Dakikalik sosyal medya yayin dongusu aktif.');
});
