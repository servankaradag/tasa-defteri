import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { prepareVoiceStem } from './voice-processor.js';
import { renderMotionGraphicClips } from './graphics-renderer.js';
import {
  buildHybridCompositionPlan,
  composeMasterVideo,
  mixLanguageMaster,
} from './timeline-composer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

function getArgValue(args, flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1].trim();
  }
  return fallback;
}

async function loadEpisodeJson(episodeArg) {
  const clean = episodeArg.replace(/\.json$/i, '');
  const candidate = path.join(PROJECT_ROOT, 'data', 'episodes', `${clean}.json`);
  const raw = await fs.readFile(candidate, 'utf-8');
  return JSON.parse(raw);
}

export async function runV2Build({
  episodeName = 'episode_16x9',
  lang = null,
  forceGraphics = false,
  forceVideo = false,
  forceAudio = false,
  skipVideo = false,
} = {}) {
  const startAll = Date.now();
  const episode = await loadEpisodeJson(episodeName);
  const targetLang = lang || episode.defaultLanguage || 'tr';

  console.log(`\n=======================================================`);
  console.log(` Tasa Defteri V2 — 16:9 Hibrit Video Motoru`);
  console.log(` Bolum: ${episode.id} | Dil: ${targetLang.toUpperCase()} | ${episode.resolution?.width || 1920}x${episode.resolution?.height || 1080} @ ${episode.fps || 30} FPS`);
  console.log(`=======================================================\n`);

  // 1. Voice stem (local_file or ElevenLabs)
  const voiceStem = await prepareVoiceStem({ episode, lang: targetLang, forceAudio });

  const plan = buildHybridCompositionPlan({ episode, lang: targetLang });
  let masterDurationSec;

  if (!skipVideo) {
    // 2. Render only short 3-5s Canvas motion graphic clips
    await renderMotionGraphicClips({
      episode,
      forceGraphics,
      onProgress: ({ segmentId, frame, totalFrames, pct }) => {
        process.stdout.write(`\r[V2 Grafik] ${segmentId}: ${pct}% (${frame}/${totalFrames} kare)`);
        if (frame === totalFrames) process.stdout.write('\n');
      },
    });

    // 3. Stage A: Language-independent silent 16:9 master video
    const stageA = await composeMasterVideo({ plan, forceVideo });
    masterDurationSec = stageA.durationSec;
  } else {
    console.log('[V2 Stage A] Atlandi (--skip-video); mevcut sessiz master video kullanilacak.');
  }

  // 4. Stage B: Separated audio stems -> -14 LUFS final MP4
  const stageB = await mixLanguageMaster({
    plan,
    voiceStem,
    masterDurationSec,
  });

  const elapsed = ((Date.now() - startAll) / 1000).toFixed(1);
  console.log(`\n[V2 Tamamlandi] ${stageB.outputPath} (${elapsed}s)`);
  return stageB;
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const args = process.argv.slice(2);
  const episodeName = getArgValue(args, '--episode', 'episode_16x9');
  const lang = getArgValue(args, '--lang', null);
  const forceGraphics = args.includes('--force-graphics');
  const forceVideo = args.includes('--force-video');
  const forceAudio = args.includes('--force-audio');
  const skipVideo = args.includes('--skip-video');

  runV2Build({
    episodeName,
    lang,
    forceGraphics,
    forceVideo,
    forceAudio,
    skipVideo,
  }).catch((err) => {
    console.error(`\n[V2 Render Hatasi] ${err.message}`);
    process.exitCode = 1;
  });
}
