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
      onEvent({
        type: 'log',
        text: `[Kuyruk] Is baslatildi (${nextJob.id}) -> Bolum: ${nextJob.episodeId} ("${nextJob.title}")`,
      });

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

      const videoPath = path.join(videosDir, `${nextJob.episodeId}.mp4`);
      const st = fs.existsSync(videoPath) ? fs.statSync(videoPath) : null;

      nextJob.status = 'COMPLETED';
      nextJob.finishedAt = new Date().toISOString();
      nextJob.videoUrl = `/output/videos/${encodeURIComponent(nextJob.episodeId)}.mp4?t=${Date.now()}`;
      nextJob.videoSize = st ? st.size : 0;
      nextJob.videoModifiedAt = st ? st.mtime.toISOString() : null;

      await notifyRenderCompleted(nextJob.title || nextJob.episodeId, { onLog: logHelper });

      onEvent({
        type: 'done',
        jobId: nextJob.id,
        episodeId: nextJob.episodeId,
        videoUrl: nextJob.videoUrl,
        videoSize: nextJob.videoSize,
        videoModifiedAt: nextJob.videoModifiedAt,
      });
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

  function enqueue({ episodeId, title, skipAudio = false }) {
    const job = {
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      episodeId,
      title: title || episodeId,
      skipAudio: Boolean(skipAudio),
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
      text: `[Kuyruk] Siraya alindi -> ${episodeId} (Durum: PENDING)`,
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
