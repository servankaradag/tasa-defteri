import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { notifyError, notifyRenderCompleted } from './notifier.js';

/**
 * Spawns a Node.js module with arguments and streams stdout/stderr lines and \r progress updates.
 */
function runNodeStep(scriptRelPath, args, { cwd, onEvent }) {
  return new Promise((resolve, reject) => {
    onEvent({ type: 'log', text: `\n$ node ${scriptRelPath} ${args.join(' ')}`.trim() });

    const proc = spawn(process.execPath, [scriptRelPath, ...args], {
      cwd,
      env: { ...process.env, FORCE_COLOR: '0' },
    });

    const handleChunk = (chunk, isErr = false) => {
      const raw = chunk.toString();
      const parts = raw.split(/(\r|\n)/);
      let lineBuf = '';
      let isCarriageUpdate = false;

      for (const token of parts) {
        if (token === '\r') {
          if (lineBuf.trim()) {
            onEvent({ type: 'progress', text: lineBuf });
            lineBuf = '';
          }
          isCarriageUpdate = true;
        } else if (token === '\n') {
          if (lineBuf.trim()) {
            onEvent({
              type: isCarriageUpdate ? 'progress' : isErr ? 'stderr' : 'log',
              text: lineBuf,
            });
          }
          lineBuf = '';
          isCarriageUpdate = false;
        } else {
          lineBuf += token;
        }
      }

      if (lineBuf.trim()) {
        onEvent({
          type: isCarriageUpdate ? 'progress' : isErr ? 'stderr' : 'log',
          text: lineBuf,
        });
      }
    };

    proc.stdout.on('data', (chunk) => handleChunk(chunk, false));
    proc.stderr.on('data', (chunk) => handleChunk(chunk, true));

    proc.on('error', (err) => {
      reject(new Error(`Islem baslatilamadi (${scriptRelPath}): ${err.message}`));
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${scriptRelPath} hata kodu ${code} ile sonlandi.`));
      }
    });
  });
}

/**
 * Creates a sequential FIFO render queue worker (strict concurrency: 1 to avoid OOM on VPS).
 */
export function createRenderQueue({
  projectRoot,
  videosDir,
  onEvent = () => {},
  stepRunner = runNodeStep,
} = {}) {
  const jobs = [];
  let isProcessing = false;
  let activeJobId = null;
  const MAX_HISTORY = 25;

  const getPublicQueue = () => jobs.map((j) => ({ ...j }));

  const emitQueue = () => {
    onEvent({
      type: 'queue_update',
      isProcessing,
      activeJobId,
      jobs: getPublicQueue(),
    });
  };

  async function processNext() {
    if (isProcessing) return;

    const nextJob = jobs.find((j) => j.status === 'PENDING');
    if (!nextJob) {
      activeJobId = null;
      emitQueue();
      return;
    }

    isProcessing = true;
    activeJobId = nextJob.id;
    nextJob.status = 'PROCESSING';
    nextJob.startedAt = new Date().toISOString();
    emitQueue();

    const logHelper = (text) => onEvent({ type: 'log', text, jobId: nextJob.id });

    try {
      const isV2 = nextJob.mode === 'v2';
      const isClip = nextJob.mode === 'clip';
      const isBaseTrack = nextJob.mode === 'basetrack';
      onEvent({
        type: 'log',
        text: isBaseTrack
          ? `[Ana Video] Is baslatildi (${nextJob.id}) -> ${nextJob.title}`
          : isClip
            ? `[Klip Fabrikasi] Is baslatildi (${nextJob.id}) -> ${nextJob.title}`
            : isV2
              ? `[Kuyruk V2] Is baslatildi (${nextJob.id}) -> Bolum: ${nextJob.episodeId} [${String(nextJob.lang || 'tr').toUpperCase()}] ("${nextJob.title}")`
              : `[Kuyruk] Is baslatildi (${nextJob.id}) -> Bolum: ${nextJob.episodeId} ("${nextJob.title}")`,
      });

      if (isBaseTrack) {
        await stepRunner('src/v2/render-basetrack.js', ['--spec', nextJob.specPath], {
          cwd: projectRoot,
          onEvent,
        });

        let btResult = null;
        if (nextJob.resultPath && fs.existsSync(nextJob.resultPath)) {
          btResult = JSON.parse(fs.readFileSync(nextJob.resultPath, 'utf-8'));
          fs.unlinkSync(nextJob.resultPath);
        }

        nextJob.status = 'COMPLETED';
        nextJob.finishedAt = new Date().toISOString();
        nextJob.videoUrl = btResult?.fileUrl || null;
        nextJob.videoSize = btResult?.size || 0;
        nextJob.baseTrack = btResult;

        onEvent({
          type: 'done',
          mode: 'basetrack',
          jobId: nextJob.id,
          baseTrack: btResult,
        });
      } else if (isClip) {
        await stepRunner('src/v2/render-clip.js', ['--spec', nextJob.specPath], {
          cwd: projectRoot,
          onEvent,
        });

        let clipResult = null;
        if (nextJob.resultPath && fs.existsSync(nextJob.resultPath)) {
          clipResult = JSON.parse(fs.readFileSync(nextJob.resultPath, 'utf-8'));
          fs.unlinkSync(nextJob.resultPath);
        }

        nextJob.status = 'COMPLETED';
        nextJob.finishedAt = new Date().toISOString();
        nextJob.videoUrl = clipResult?.fileUrl || null;
        nextJob.videoSize = clipResult?.size || 0;
        nextJob.clip = clipResult;

        onEvent({
          type: 'done',
          mode: 'clip',
          jobId: nextJob.id,
          clip: clipResult,
        });
      } else {
        let videoPath;
        let publicVideoName;

        if (isV2) {
          const v2Args = [
            '--episode',
            nextJob.episodeFile || nextJob.episodeId,
            '--lang',
            nextJob.lang || 'tr',
          ];
          if (nextJob.skipVideo) v2Args.push('--skip-video');
          if (nextJob.forceGraphics) v2Args.push('--force-graphics');
          if (nextJob.forceVideo) v2Args.push('--force-video');
          if (nextJob.forceAudio) v2Args.push('--force-audio');

          await stepRunner('src/v2/render-v2.js', v2Args, { cwd: projectRoot, onEvent });

          const outBase = `${nextJob.outputId || nextJob.episodeId}_${nextJob.lang || 'tr'}`;
          publicVideoName = `${outBase}.mp4`;
          videoPath = path.join(videosDir, publicVideoName);
        } else {
          if (!nextJob.skipAudio) {
            await stepRunner(
              'src/services/elevenlabs.js',
              ['--episode', nextJob.episodeId],
              { cwd: projectRoot, onEvent }
            );
          } else {
            onEvent({
              type: 'log',
              text: `[Kuyruk] (${nextJob.episodeId}) Mevcut ses dosyasi korunuyor (generate-audio atlandi).`,
            });
          }

          await stepRunner(
            'src/render.js',
            ['--episode', nextJob.episodeId],
            { cwd: projectRoot, onEvent }
          );

          publicVideoName = `${nextJob.episodeId}.mp4`;
          videoPath = path.join(videosDir, publicVideoName);
        }

        const st = fs.existsSync(videoPath) ? fs.statSync(videoPath) : null;

        nextJob.status = 'COMPLETED';
        nextJob.finishedAt = new Date().toISOString();
        nextJob.videoUrl = `/output/videos/${encodeURIComponent(publicVideoName)}?t=${Date.now()}`;
        nextJob.videoSize = st ? st.size : 0;
        nextJob.videoModifiedAt = st ? st.mtime.toISOString() : null;

        const notifyLabel = isV2
          ? `${nextJob.title || nextJob.episodeId} (V2 16:9 ${String(nextJob.lang || 'tr').toUpperCase()})`
          : nextJob.title || nextJob.episodeId;
        await notifyRenderCompleted(notifyLabel, { onLog: logHelper });

        onEvent({
          type: 'done',
          mode: nextJob.mode,
          jobId: nextJob.id,
          episodeId: nextJob.episodeId,
          episodeFile: nextJob.episodeFile || nextJob.episodeId,
          outputId: nextJob.outputId || nextJob.episodeId,
          lang: nextJob.lang || null,
          videoUrl: nextJob.videoUrl,
          videoSize: nextJob.videoSize,
          videoModifiedAt: nextJob.videoModifiedAt,
        });
      }
    } catch (err) {
      nextJob.status = 'FAILED';
      nextJob.error = err.message;
      nextJob.finishedAt = new Date().toISOString();

      onEvent({ type: 'error', text: `[Kuyruk Hatasi] (${nextJob.episodeId}) ${err.message}` });
      await notifyError(err.message, { onLog: logHelper });
    } finally {
      isProcessing = false;
      activeJobId = null;
      emitQueue();
      setImmediate(() => {
        processNext();
      });
    }
  }

  function enqueue({
    mode = 'v1',
    episodeId,
    episodeFile = null,
    outputId = null,
    title,
    skipAudio = false,
    lang = 'tr',
    skipVideo = false,
    forceGraphics = false,
    forceVideo = false,
    forceAudio = false,
    specPath = null,
    resultPath = null,
  }) {
    const job = {
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: mode === 'basetrack' ? 'basetrack' : mode === 'clip' ? 'clip' : mode === 'v2' ? 'v2' : 'v1',
      episodeId,
      episodeFile: episodeFile || episodeId,
      outputId: outputId || episodeId,
      title: title || episodeId,
      skipAudio: Boolean(skipAudio),
      lang: String(lang || 'tr').toLowerCase(),
      skipVideo: Boolean(skipVideo),
      forceGraphics: Boolean(forceGraphics),
      forceVideo: Boolean(forceVideo),
      forceAudio: Boolean(forceAudio),
      specPath,
      resultPath,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null,
      videoUrl: null,
      error: null,
    };

    jobs.push(job);
    if (jobs.length > MAX_HISTORY) {
      const removableIdx = jobs.findIndex(
        (j) => j.status === 'COMPLETED' || j.status === 'FAILED'
      );
      if (removableIdx !== -1) {
        jobs.splice(removableIdx, 1);
      }
    }

    onEvent({
      type: 'log',
      text:
        job.mode === 'clip'
          ? `[Klip Fabrikasi] Siraya alindi -> ${job.title} (PENDING)`
          : job.mode === 'v2'
            ? `[Kuyruk V2] Siraya alindi -> ${job.episodeId} [${job.lang.toUpperCase()}${job.skipVideo ? ' · --skip-video' : ''}${job.forceGraphics || job.forceVideo ? ' · ZORLA' : ''}] (PENDING)`
            : `[Kuyruk] Siraya alindi -> ${episodeId} (Durum: PENDING)`,
    });
    emitQueue();
    setImmediate(() => {
      processNext();
    });

    return { ...job };
  }

  return {
    enqueue,
    getState: () => ({
      isProcessing,
      activeJobId,
      jobs: getPublicQueue(),
    }),
  };
}
