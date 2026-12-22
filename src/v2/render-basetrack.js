import fs from 'node:fs/promises';
import { renderBaseTrackVideo } from './graphics-renderer.js';

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return null;
}

async function main() {
  const specPath = getArgValue('--spec');
  if (!specPath) {
    throw new Error('Kullanim: node src/v2/render-basetrack.js --spec <spec.json>');
  }

  const raw = await fs.readFile(specPath, 'utf-8');
  const spec = JSON.parse(raw);

  // Uses optimized Base Track H.264 profile (-crf 20 -maxrate 8M -bufsize 16M -pix_fmt yuv420p -movflags +faststart)
  const enableSfx = spec.enableSfx === true || (spec.enableSfx === undefined && spec.includeSfx === true);
  const maxDurationSec =
    spec.maxDurationSec !== undefined && spec.maxDurationSec !== null && Number(spec.maxDurationSec) > 0
      ? Number(spec.maxDurationSec)
      : null;
  const result = await renderBaseTrackVideo({
    project: spec.project,
    fps: spec.fps,
    enableSfx,
    includeSfx: enableSfx,
    showProgressStrip: spec.showProgressStrip === true,
    maxDurationSec,
    outputName: spec.outputName,
    onProgress: ({ pct, frame, totalFrames, sceneIdx, sceneCount, avgFps, elapsedSec, workers }) => {
      process.stdout.write(
        `\r[Ana Video] ${pct}% (${sceneIdx}/${sceneCount} sahne · ${frame}/${totalFrames} kare · ${avgFps || 0} FPS · ${workers || 1} worker · ${elapsedSec || 0}s)`
      );
    },
  });
  process.stdout.write('\n');

  if (spec.resultPath) {
    await fs.writeFile(spec.resultPath, JSON.stringify(result, null, 2), 'utf-8');
  }
  await fs.unlink(specPath).catch(() => {});
}

main().catch((err) => {
  console.error(`\n[Ana Video Hatasi] ${err.message}`);
  process.exit(1);
});
