import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import cron from 'node-cron';
import { notifyError, notifyPublishSuccess } from '../notifier.js';
import { getInstagramStatus, publishInstagramReel } from './instagram.js';
import { getYouTubeStatus, publishYouTubeShort } from './youtube.js';
import { getTikTokStatus, publishTikTokVideo } from './tiktok.js';

const processingIds = new Set();

/**
 * Reads the scheduled publish queue from data/schedule.json safely.
 */
export async function readScheduleQueue(schedulePath) {
  try {
    const raw = await fsp.readFile(schedulePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.items)) return parsed.items;
    return [];
  } catch {
    return [];
  }
}

/**
 * Persists the schedule queue array cleanly to data/schedule.json.
 */
export async function writeScheduleQueue(schedulePath, items) {
  await fsp.mkdir(path.dirname(schedulePath), { recursive: true });
  await fsp.writeFile(schedulePath, JSON.stringify(items, null, 2), 'utf-8');
}

/**
 * Aggregates connection status for YouTube, Instagram, and TikTok.
 */
export function getAllSocialStatuses() {
  return {
    youtube: getYouTubeStatus(),
    instagram: getInstagramStatus(),
    tiktok: getTikTokStatus(),
  };
}

/**
 * Publishes an entry across all selected platforms and updates its status in data/schedule.json.
 */
export async function executePublishJob({
  entry,
  schedulePath,
  videoPath,
  videosDir = null,
  issueTempVideoUrl,
  onLog = () => {},
  onScheduleUpdate = () => {},
}) {
  if (processingIds.has(entry.id)) return entry;
  processingIds.add(entry.id);

  const resolvedVideoPath =
    entry.episodeId && videosDir
      ? path.join(videosDir, `${entry.episodeId}.mp4`)
      : videoPath;

  const updateItemInStore = async (patch) => {
    const list = await readScheduleQueue(schedulePath);
    const idx = list.findIndex((item) => item.id === entry.id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...patch };
    } else {
      list.unshift({ ...entry, ...patch });
    }
    await writeScheduleQueue(schedulePath, list);
    onScheduleUpdate(list);
    return idx !== -1 ? list[idx] : { ...entry, ...patch };
  };

  try {
    if (!fs.existsSync(resolvedVideoPath)) {
      throw new Error(`Video dosyasi bulunamadi (${path.basename(resolvedVideoPath)}). Once video uretin.`);
    }

    await updateItemInStore({ status: 'YÜKLENİYOR', error: null });
    onLog(`[Dağıtım] "${entry.title}" (${entry.episodeId || 'default'}) icin yukleme baslatildi -> [${entry.platforms.join(', ')}]`);

    const captionWithTags = [entry.caption, entry.hashtags].filter(Boolean).join('\n\n');
    const results = {};
    const errors = [];
    let anyMock = false;

    const platformLabels = {
      youtube: 'YouTube Shorts',
      instagram: 'Instagram Reels',
      tiktok: 'TikTok',
    };

    await Promise.all(
      entry.platforms.map(async (platform) => {
        try {
          let res;
          if (platform === 'youtube') {
            res = await publishYouTubeShort({
              videoPath: resolvedVideoPath,
              title: entry.title,
              description: entry.caption,
              hashtags: entry.hashtags,
              publishAt: entry.isScheduled && entry.scheduledAt ? entry.scheduledAt : null,
              onLog,
            });
          } else if (platform === 'instagram') {
            res = await publishInstagramReel({
              videoPath: resolvedVideoPath,
              caption: captionWithTags,
              issueTempVideoUrl,
              onLog,
            });
          } else if (platform === 'tiktok') {
            res = await publishTikTokVideo({
              videoPath: resolvedVideoPath,
              title: `${entry.title} ${entry.hashtags || ''}`.trim(),
              onLog,
            });
          }

          if (res) {
            results[platform] = res;
            if (res.mode === 'mock') anyMock = true;
            await notifyPublishSuccess(
              platformLabels[platform] || platform,
              res.url || res.postId || 'OK',
              { onLog }
            );
          }
        } catch (err) {
          const msg = err.message || 'Bilinmeyen hata';
          results[platform] = { status: 'HATA', error: msg };
          errors.push(`${platform.toUpperCase()}: ${msg}`);
          onLog(`[HATA] (${platform}) ${msg}`);
          await notifyError(`${platformLabels[platform] || platform} - ${msg}`, { onLog });
        }
      })
    );

    if (errors.length > 0 && Object.values(results).every((r) => r.status === 'HATA')) {
      const errSummary = `HATA: ${errors.join(' | ')}`;
      return await updateItemInStore({
        status: 'HATA',
        error: errSummary,
        results,
        publishedAt: new Date().toISOString(),
      });
    }

    if (errors.length > 0) {
      const partialErr = `Kısmi Hata -> ${errors.join(' | ')}`;
      return await updateItemInStore({
        status: 'HATA',
        error: partialErr,
        results,
        publishedAt: new Date().toISOString(),
      });
    }

    const finalStatus = anyMock ? 'YAYINDA (Simülasyon)' : 'YAYINDA';
    onLog(`[Dağıtım] Tamamlandi -> ${finalStatus}`);
    return await updateItemInStore({
      status: finalStatus,
      error: null,
      results,
      publishedAt: new Date().toISOString(),
    });
  } catch (err) {
    const errText = `HATA: ${err.message}`;
    onLog(`[Dağıtım Hatası] ${err.message}`);
    await notifyError(err.message, { onLog });
    return await updateItemInStore({
      status: 'HATA',
      error: errText,
    });
  } finally {
    processingIds.delete(entry.id);
  }
}

/**
 * Starts a 1-minute node-cron scheduler that triggers due 'BEKLİYOR' entries in data/schedule.json.
 */
export function startSocialScheduler({
  schedulePath,
  videoPath,
  videosDir = null,
  issueTempVideoUrl,
  onLog = () => {},
  onScheduleUpdate = () => {},
}) {
  const task = cron.schedule('* * * * *', async () => {
    try {
      const list = await readScheduleQueue(schedulePath);
      const nowMs = Date.now();
      const dueEntries = list.filter(
        (item) =>
          item.status === 'BEKLİYOR' &&
          !processingIds.has(item.id) &&
          item.scheduledAt &&
          Date.parse(item.scheduledAt) <= nowMs
      );

      for (const entry of dueEntries) {
        onLog(`[Zamanlayıcı] Yayin saati geldi: "${entry.title}" (${entry.displayTime})`);
        executePublishJob({
          entry,
          schedulePath,
          videoPath,
          videosDir,
          issueTempVideoUrl,
          onLog,
          onScheduleUpdate,
        }).catch((err) => onLog(`[Zamanlayıcı Hatası] ${err.message}`));
      }
    } catch (err) {
      onLog(`[Zamanlayıcı Okuma Hatası] ${err.message}`);
    }
  });

  return task;
}
