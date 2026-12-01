import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_AUDIO_DIR = path.join(PROJECT_ROOT, 'assets', 'audio');
const DEFAULT_TRACKS_PATH = path.join(PROJECT_ROOT, 'data', 'tracks.json');

/**
 * Probes an audio/media file duration in seconds using ffprobe.
 */
export function getAudioDurationSec(audioPath) {
  return new Promise((resolve) => {
    const args = [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      audioPath,
    ];

    const proc = spawn('ffprobe', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    proc.on('error', () => resolve(null));
    proc.on('close', (code) => {
      if (code !== 0) return resolve(null);
      const parsed = parseFloat(stdout.trim());
      resolve(Number.isFinite(parsed) ? parsed : null);
    });
  });
}

/**
 * Resolves the background music track from data/tracks.json (by trackId or random fallback).
 */
export function resolveTrack({
  trackId = '',
  tracksPath = DEFAULT_TRACKS_PATH,
  audioDir = DEFAULT_AUDIO_DIR,
} = {}) {
  if (fs.existsSync(tracksPath)) {
    const tracks = JSON.parse(fs.readFileSync(tracksPath, 'utf-8'));
    const available = tracks.filter((t) =>
      fs.existsSync(path.join(audioDir, t.filename))
    );

    if (available.length > 0) {
      const requested = typeof trackId === 'string' ? trackId.trim() : '';
      let chosen = null;

      if (requested) {
        chosen = available.find((t) => t.id === requested) || null;
        if (!chosen) {
          console.warn(`[Muzik] "${requested}" bulunamadi veya dosyasi eksik, rastgele parca seciliyor.`);
        }
      }

      if (!chosen) {
        chosen = available[Math.floor(Math.random() * available.length)];
      }

      return {
        ...chosen,
        filePath: path.join(audioDir, chosen.filename),
      };
    }
  }

  const fallbackPath = path.join(audioDir, 'ambient.mp3');
  if (fs.existsSync(fallbackPath)) {
    return {
      id: 'ambient',
      filename: 'ambient.mp3',
      name: 'Ambient Loop',
      startTime: 0,
      volume: 0.06,
      filePath: fallbackPath,
    };
  }

  return null;
}

/**
 * Builds FFmpeg arguments for stitching PNG frames + voiceover + dynamic background track.
 */
export function buildStitchArgs({
  inputPattern,
  audioPath,
  outputPath,
  fps = 30,
  totalFrames = null,
  track = null,
}) {
  const durNum = totalFrames ? totalFrames / fps : null;
  const targetDur = durNum ? durNum.toFixed(3) : null;

  const args = ['-y', '-framerate', String(fps), '-i', inputPattern, '-i', audioPath];

  if (track && track.filePath) {
    const startTime = Number(track.startTime) || 0;
    const volume = Number(track.volume) || 0.06;

    args.push('-ss', String(startTime));
    if (targetDur) {
      args.push('-t', targetDur);
    }
    args.push('-i', track.filePath);

    const fadeOutDur = durNum ? Math.min(2, durNum).toFixed(3) : '2.000';
    const fadeOutStart = durNum ? Math.max(0, durNum - 2.5).toFixed(3) : '0.000';
    const voicePad = targetDur ? `,apad=whole_dur=${targetDur}` : '';
    const ambPad = targetDur ? `,apad=whole_dur=${targetDur}` : '';

    const filterComplex = [
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo${voicePad}[voice]`,
      `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asetpts=PTS-STARTPTS,afade=t=in:ss=0:d=1.5,afade=t=out:st=${fadeOutStart}:d=${fadeOutDur},volume=${volume}${ambPad}[amb]`,
      `[voice][amb]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[mixed]`,
      `[mixed]loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
    ].join(';');

    args.push('-filter_complex', filterComplex, '-map', '0:v:0', '-map', '[aout]');
  }

  args.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '18',
    '-preset',
    'fast',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '44100'
  );

  if (!track) {
    const padPrefix = targetDur ? `apad=whole_dur=${targetDur},` : '';
    args.push('-af', `${padPrefix}loudnorm=I=-14:TP=-1.5:LRA=11`);
    if (targetDur) {
      args.push('-t', targetDur);
    } else {
      args.push('-shortest');
    }
  } else if (targetDur) {
    args.push('-t', targetDur);
  }

  args.push('-movflags', '+faststart', outputPath);
  return { args, track };
}

/**
 * Stitches sequential PNG frames, voiceover MP3, and selected track into an H.264 MP4 video.
 */
export function stitchVideo({
  framesDir,
  audioPath,
  outputPath,
  fps = 30,
  totalFrames = null,
  trackId = '',
  tracksPath = DEFAULT_TRACKS_PATH,
  audioDir = DEFAULT_AUDIO_DIR,
}) {
  return new Promise((resolve, reject) => {
    const inputPattern = path.join(framesDir, 'frame_%05d.png');
    const track = resolveTrack({ trackId, tracksPath, audioDir });

    const { args } = buildStitchArgs({
      inputPattern,
      audioPath,
      outputPath,
      fps,
      totalFrames,
      track,
    });

    if (track) {
      console.log(
        `\n[FFmpeg] Muzik secildi: ${track.name} (id: ${track.id}, start: ${track.startTime}s, volume: ${track.volume})`
      );
      console.log('[FFmpeg] Kareler, konusma ve dinamik fon muzigi birlestiriliyor...');
    } else {
      console.log('\n[FFmpeg] Kareler ve ses birlestiriliyor...');
    }

    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    let stderrLog = '';
    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderrLog += text;
      const frameMatch = text.match(/frame=\s*(\d+)/);
      if (frameMatch && totalFrames) {
        const current = Math.min(Number(frameMatch[1]), totalFrames);
        const pct = Math.round((current / totalFrames) * 100);
        process.stdout.write(`\r[FFmpeg] Kodlaniyor: ${pct}% (${current}/${totalFrames} kare)`);
      }
    });

    proc.on('error', (err) => {
      reject(new Error(`FFmpeg baslatilamadi: ${err.message}`));
    });

    proc.on('close', (code) => {
      if (totalFrames) process.stdout.write('\n');
      if (code === 0) {
        console.log(`[FFmpeg] Video hazir: ${outputPath}`);
        resolve(outputPath);
      } else {
        reject(new Error(`FFmpeg hata kodu ${code}:\n${stderrLog.slice(-1000)}`));
      }
    });
  });
}
