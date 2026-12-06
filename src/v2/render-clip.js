import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderStandaloneGraphicClip } from './graphics-renderer.js';

const __filename = fileURLToPath(import.meta.url);

function getArg(args, flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const args = process.argv.slice(2);
  const specPath = getArg(args, '--spec');
  if (!specPath) {
    console.error('[CapCut Klip Hatasi] --spec <json> argumani zorunludur.');
    process.exit(1);
  }

  (async () => {
    const raw = await fs.readFile(specPath, 'utf-8');
    const spec = JSON.parse(raw);

    const result = await renderStandaloneGraphicClip({
      template: spec.template,
      props: spec.props || {},
      durationSec: spec.durationSec,
      fps: spec.fps,
      format: spec.format,
      includeSfx: spec.includeSfx !== false,
      clipName: spec.clipName || '',
      onProgress: ({ frame, totalFrames, pct }) => {
        process.stdout.write(`\r[CapCut Klip] ${pct}% (${frame}/${totalFrames} kare)`);
        if (frame === totalFrames) process.stdout.write('\n');
      },
    });

    if (spec.resultPath) {
      await fs.writeFile(spec.resultPath, JSON.stringify(result, null, 2), 'utf-8');
    }
    await fs.unlink(specPath).catch(() => {});
  })().catch((err) => {
    console.error(`\n[CapCut Klip Hatasi] ${err.message}`);
    process.exitCode = 1;
  });
}
