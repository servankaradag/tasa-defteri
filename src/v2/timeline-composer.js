import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getAudioDurationSec, resolveTrack } from '../services/stitcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function runFfmpeg(args, label = 'FFmpeg') {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => reject(new Error(`${label} baslatilamadi: ${err.message}`)));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} hata kodu ${code}:\n${stderr.slice(-900)}`));
    });
  });
}

function getVideoDimensions(filePath) {
  return new Promise((resolve) => {
    const proc = spawn(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'csv=s=x:p=0',
        filePath,
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    );
    let out = '';
    proc.stdout.on('data', (d) => {
      out += d.toString();
    });
    proc.on('error', () => resolve({ width: 480, height: 270 }));
    proc.on('close', () => {
      const m = out.trim().match(/^(\d+)x(\d+)/);
      if (m) {
        resolve({ width: Number(m[1]), height: Number(m[2]) });
      } else {
        resolve({ width: 480, height: 270 });
      }
    });
  });
}

/**
 * Builds the declarative hybrid composition plan for inspection or execution.
 */
export function buildHybridCompositionPlan({ episode, lang = null }) {
  const targetLang = lang || episode.defaultLanguage || 'tr';
  const workDir = path.join(PROJECT_ROOT, 'output', 'v2', episode.id);
  const masterVideoPath = path.join(workDir, 'master_video_silent.mp4');
  const finalOutputPath = path.join(
    PROJECT_ROOT,
    'output',
    'videos',
    `${episode.id}_${targetLang}.mp4`
  );

  const segments = (episode.timeline || []).map((seg) => {
    const isAlphaGraphic =
      seg.type === 'motion_graphic' && Boolean(seg.background?.source || seg.props?.transparent);
    const clipExt = isAlphaGraphic ? '.mov' : '.mp4';

    return {
      id: seg.id,
      type: seg.type,
      startSec: seg.startSec,
      durationSec: seg.durationSec,
      sourcePath:
        seg.type === 'motion_graphic'
          ? path.join(workDir, 'clips', `${seg.id}${clipExt}`)
          : path.resolve(PROJECT_ROOT, seg.source || ''),
      background: seg.background?.source
        ? {
            ...seg.background,
            sourcePath: path.resolve(PROJECT_ROOT, seg.background.source),
          }
        : null,
      trim: seg.trim || null,
      style: seg.style || seg.visual?.style || null,
      visual: seg.visual || {},
      transitionOut: seg.transitionOut || { type: 'cut', durationSec: 0 },
    };
  });

  return {
    episodeId: episode.id,
    lang: targetLang,
    resolution: episode.resolution || { width: 1920, height: 1080 },
    fps: episode.fps || 30,
    workDir,
    masterVideoPath,
    finalOutputPath,
    segments,
    audioStems: {
      voice: episode.audio?.voices?.[targetLang] || null,
      music: episode.audio?.music || null,
      sfx: episode.audio?.sfx || [],
      loudnessTarget: 'loudnorm=I=-14:TP=-1.5:LRA=11',
    },
  };
}

/**
 * Normalizes a single timeline segment (broll / meme / motion_graphic) to 1920x1080 @ 30fps yuv420p.
 */
async function normalizeSegment({
  seg,
  prevTransition,
  outPath,
  width,
  height,
  fps,
}) {
  if (!fs.existsSync(seg.sourcePath)) {
    throw new Error(
      `Timeline segmenti icin kaynak dosya bulunamadi (${seg.id}): ${seg.sourcePath}`
    );
  }

  const dur = Number(seg.durationSec) || 4;
  const inSec = Number(seg.trim?.inSec) || 0;
  const speed = Number(seg.visual?.speed) || 1.0;
  const dim = Number(seg.visual?.dimOverlay) || 0;
  const scaleMode = seg.visual?.scaleMode || 'cover';

  // Composite mode: Transparent motion_graphic (.mov RGBA) overlaid onto dimmed/blurred B-roll background
  if (seg.type === 'motion_graphic' && seg.background?.sourcePath) {
    const bgPath = seg.background.sourcePath;
    if (!fs.existsSync(bgPath)) {
      throw new Error(`Grafik arka plan videosu bulunamadi (${seg.id}): ${bgPath}`);
    }

    const bgInSec = Number(seg.background.trim?.inSec) || 0;
    const bgDim = Number.isFinite(Number(seg.background.dimOverlay))
      ? Number(seg.background.dimOverlay)
      : 0.65;
    const blurSigma = Number(seg.background.blurSigma) || 0;
    const bgDur = await getAudioDurationSec(bgPath);
    const bgIsGif = path.extname(bgPath).toLowerCase() === '.gif';
    const bgNeedsLoop = !bgIsGif && bgDur !== null && bgDur < bgInSec + dur + 0.1;

    const bgFilters = [
      `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${width}:${height}`,
      `fps=${fps}`,
      'setsar=1',
    ];
    if (blurSigma > 0) {
      bgFilters.push(`gblur=sigma=${blurSigma}`);
    }
    if (bgDim > 0 && bgDim < 1) {
      bgFilters.push(`drawbox=x=0:y=0:w=iw:h=ih:color=black@${bgDim.toFixed(2)}:t=fill`);
    }

    const args = ['-y'];
    if (bgIsGif) {
      args.push('-ignore_loop', '0');
    } else if (bgNeedsLoop) {
      args.push('-stream_loop', '-1');
    }
    if (bgInSec > 0 && !bgIsGif) {
      args.push('-ss', String(bgInSec));
    }
    args.push('-i', bgPath, '-i', seg.sourcePath);

    const filterComplex = [
      `[0:v]${bgFilters.join(',')}[bg]`,
      `[1:v]fps=${fps},format=rgba[fg]`,
      `[bg][fg]overlay=0:0:shortest=1,format=yuv420p[vout]`,
    ].join(';');

    args.push(
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-t',
      dur.toFixed(3),
      '-an',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '18',
      '-preset',
      'fast',
      '-r',
      String(fps),
      '-video_track_timescale',
      '15360',
      outPath
    );

    await runFfmpeg(args, `StageA:${seg.id}:overlay`);
    return;
  }

  const isGif = path.extname(seg.sourcePath).toLowerCase() === '.gif';
  const srcDur = await getAudioDurationSec(seg.sourcePath);
  const needsLoop =
    !isGif && seg.type !== 'motion_graphic' && srcDur !== null && srcDur < inSec + dur / speed + 0.1;

  // Framed card mode for low-res memes / archival clips:
  // Blurred darkened backdrop + crisp centered rounded-corner card with soft drop shadow.
  const visualStyle = seg.style || seg.visual?.style;
  if (visualStyle === 'framed_card' && seg.type !== 'motion_graphic') {
    const srcDims = await getVideoDimensions(seg.sourcePath);
    const maxCardW = Math.round(width * (Number(seg.visual?.cardMaxWidthRatio) || 0.68));
    const maxCardH = Math.round(height * (Number(seg.visual?.cardMaxHeightRatio) || 0.72));
    const fitScale = Math.min(maxCardW / Math.max(1, srcDims.width), maxCardH / Math.max(1, srcDims.height));
    const cardW = Math.max(64, Math.floor((srcDims.width * fitScale) / 2) * 2);
    const cardH = Math.max(64, Math.floor((srcDims.height * fitScale) / 2) * 2);
    const radius = Math.min(Number(seg.visual?.cardRadius) || 28, Math.floor(Math.min(cardW, cardH) / 4));
    const bgBlur = Number(seg.visual?.blurSigma) || 28;
    const bgDim = Number.isFinite(Number(seg.visual?.dimOverlay))
      ? Number(seg.visual.dimOverlay)
      : 0.58;

    const cx = ((cardW - 1) / 2).toFixed(2);
    const cy = ((cardH - 1) / 2).toFixed(2);
    const hx = (cardW / 2 - 0.5 - radius).toFixed(2);
    const hy = (cardH / 2 - 0.5 - radius).toFixed(2);
    const sdfAlpha = `clip(255*(${radius}+0.5-hypot(max(0,abs(X-${cx})-${hx}),max(0,abs(Y-${cy})-${hy}))),0,255)`;

    const sp = 56;
    const shW = cardW + sp * 2;
    const shH = cardH + sp * 2;
    const speedPart = speed !== 1.0 && speed > 0 ? `setpts=PTS/${speed},` : '';

    // Crisp MrBeast-style hard cut (zero black dip fades between segments)
    const postTail = ',format=yuv420p';

    const filterComplex = [
      `[0:v]${speedPart}fps=${fps},setsar=1,split=2[bg_in][fg_in]`,
      `[bg_in]scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},gblur=sigma=${bgBlur},drawbox=x=0:y=0:w=iw:h=ih:color=black@${bgDim.toFixed(2)}:t=fill[bg]`,
      `[fg_in]scale=${cardW}:${cardH}:flags=lanczos,unsharp=3:3:0.35,format=rgba[fg_rgba]`,
      `color=c=black:s=${cardW}x${cardH}:r=1:d=1,format=gray,geq=lum='${sdfAlpha}'[mask_gray]`,
      `[fg_rgba][mask_gray]alphamerge=eof_action=repeat[card_rgba]`,
      `color=c=black@0.0:s=${cardW}x${cardH}:r=1:d=1,format=rgba,geq=r=0:g=0:b=0:a='0.58*${sdfAlpha}',pad=${shW}:${shH}:${sp}:${sp}:color=black@0.0,gblur=sigma=22[shadow_1f]`,
      `[bg][shadow_1f]overlay=x=(W-w)/2:y=(H-h)/2+16:eof_action=repeat[bg_sh]`,
      `[bg_sh][card_rgba]overlay=x=(W-w)/2:y=(H-h)/2:shortest=1${postTail}[vout]`,
    ].join(';');

    const args = ['-y'];
    if (isGif) {
      args.push('-ignore_loop', '0');
    } else if (needsLoop) {
      args.push('-stream_loop', '-1');
    }
    if (inSec > 0 && !isGif) {
      args.push('-ss', String(inSec));
    }
    args.push(
      '-i',
      seg.sourcePath,
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-t',
      dur.toFixed(3),
      '-an',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '18',
      '-preset',
      'fast',
      '-r',
      String(fps),
      '-video_track_timescale',
      '15360',
      outPath
    );

    await runFfmpeg(args, `StageA:${seg.id}:framed_card`);
    return;
  }

  const vfParts = [];
  if (scaleMode === 'contain') {
    vfParts.push(
      `scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos`,
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#0B0C0E`
    );
  } else {
    vfParts.push(
      `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${width}:${height}`
    );
  }

  if (speed !== 1.0 && speed > 0) {
    vfParts.push(`setpts=PTS/${speed}`);
  }

  if (dim > 0 && dim < 1) {
    vfParts.push(`drawbox=x=0:y=0:w=iw:h=ih:color=black@${dim.toFixed(2)}:t=fill`);
  }

  // Crisp MrBeast-style hard cut: no black dip-fade gaps between segments
  vfParts.push(`fps=${fps}`, 'setsar=1', 'format=yuv420p');

  const args = ['-y'];
  if (isGif) {
    args.push('-ignore_loop', '0');
  } else if (needsLoop) {
    args.push('-stream_loop', '-1');
  }
  if (inSec > 0 && !isGif && seg.type !== 'motion_graphic') {
    args.push('-ss', String(inSec));
  }
  args.push(
    '-i',
    seg.sourcePath,
    '-t',
    dur.toFixed(3),
    '-an',
    '-vf',
    vfParts.join(','),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '18',
    '-preset',
    'fast',
    '-r',
    String(fps),
    '-video_track_timescale',
    '15360',
    outPath
  );

  await runFfmpeg(args, `StageA:${seg.id}`);
}

/**
 * STAGE A: Builds language-independent silent 1920x1080 master video (master_video_silent.mp4).
 * Cached automatically so English/other dubbing passes only re-run Stage B.
 */
export async function composeMasterVideo({
  plan,
  forceVideo = false,
}) {
  const { width, height } = plan.resolution;
  const fps = plan.fps;
  const normDir = path.join(plan.workDir, 'normalized');
  await fsp.mkdir(normDir, { recursive: true });

  const sigPayload = plan.segments.map((s) => ({
    id: s.id,
    type: s.type,
    dur: s.durationSec,
    trim: s.trim,
    style: s.style,
    visual: s.visual,
    background: s.background,
    bgMtime: s.background?.sourcePath && fs.existsSync(s.background.sourcePath)
      ? fs.statSync(s.background.sourcePath).mtimeMs
      : 0,
    transitionOut: s.transitionOut,
    mtime: fs.existsSync(s.sourcePath) ? fs.statSync(s.sourcePath).mtimeMs : 0,
  }));
  const masterSig = crypto
    .createHash('sha256')
    .update(JSON.stringify({ rev: 'v2.3-hardcut', segments: sigPayload }))
    .digest('hex')
    .slice(0, 16);
  const hashFile = path.join(plan.workDir, 'master_video_silent.hash');

  if (
    !forceVideo &&
    fs.existsSync(plan.masterVideoPath) &&
    fs.existsSync(hashFile) &&
    (await fsp.readFile(hashFile, 'utf-8')).trim() === masterSig
  ) {
    const durSec = await getAudioDurationSec(plan.masterVideoPath);
    console.log(
      `[V2 Stage A] Onbellekteki sessiz video master kullaniliyor (${durSec?.toFixed(2)}s): ${plan.masterVideoPath}`
    );
    return { masterVideoPath: plan.masterVideoPath, durationSec: durSec, cached: true };
  }

  console.log(`[V2 Stage A] ${plan.segments.length} segment ${width}x${height} @ ${fps} FPS normalize ediliyor...`);
  const normalizedFiles = [];

  for (let i = 0; i < plan.segments.length; i++) {
    const seg = plan.segments[i];
    const prevTransition = i > 0 ? plan.segments[i - 1].transitionOut : null;
    const normPath = path.join(normDir, `${String(i + 1).padStart(3, '0')}_${seg.id}.mp4`);

    console.log(`[V2 Stage A] (${i + 1}/${plan.segments.length}) ${seg.id} [${seg.type}, ${seg.durationSec}s]`);
    await normalizeSegment({
      seg,
      prevTransition,
      outPath: normPath,
      width,
      height,
      fps,
    });
    normalizedFiles.push(normPath);
  }

  const concatListPath = path.join(plan.workDir, 'concat_list.txt');
  const concatBody = normalizedFiles
    .map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
    .join('\n');
  await fsp.writeFile(concatListPath, concatBody, 'utf-8');

  console.log('[V2 Stage A] Segmentler sessiz master video olarak birlestiriliyor...');
  await runFfmpeg(
    [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      plan.masterVideoPath,
    ],
    'StageA:concat'
  );

  await fsp.writeFile(hashFile, masterSig, 'utf-8');
  const durSec = await getAudioDurationSec(plan.masterVideoPath);
  console.log(`[V2 Stage A] Master video hazir (${durSec?.toFixed(2)}s): ${plan.masterVideoPath}`);
  return { masterVideoPath: plan.masterVideoPath, durationSec: durSec, cached: false };
}

/**
 * STAGE B: Muxes the silent master video (-c:v copy) with separated Voice[lang] + Music + SFX stems
 * and normalizes the final broadcast output to -14 LUFS.
 */
export async function mixLanguageMaster({
  plan,
  voiceStem,
  masterDurationSec,
}) {
  await fsp.mkdir(path.dirname(plan.finalOutputPath), { recursive: true });

  const durNum = masterDurationSec || (await getAudioDurationSec(plan.masterVideoPath)) || 10;
  const durStr = durNum.toFixed(3);

  const args = ['-y', '-i', plan.masterVideoPath, '-i', voiceStem.voicePath];
  const filterChains = [];
  const mixInputs = [];

  let nextInputIdx = 2;

  // Music stem (optional)
  const musicCfg = plan.audioStems.music;
  let musicTrack = null;
  if (musicCfg && (musicCfg.trackId !== undefined || musicCfg.file)) {
    musicTrack = musicCfg.file
      ? {
          id: 'custom',
          name: path.basename(musicCfg.file),
          startTime: Number(musicCfg.startTime) || 0,
          filePath: path.resolve(PROJECT_ROOT, musicCfg.file),
        }
      : resolveTrack({ trackId: musicCfg.trackId || '' });

    if (musicTrack && !fs.existsSync(musicTrack.filePath)) {
      musicTrack = null;
    }
  }

  const useSidechain = Boolean(musicTrack && Number(musicCfg?.duckingUnderVoiceDb));

  if (useSidechain) {
    filterChains.push(
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${durStr},asplit=2[voice_main][voice_sc]`
    );
  } else {
    filterChains.push(
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${durStr}[voice_main]`
    );
  }
  mixInputs.push('[voice_main]');

  if (musicTrack) {
    const startSec = Number(musicTrack.startTime) || 0;
    const musicVolDb = Number.isFinite(Number(musicCfg?.volumeDb)) ? Number(musicCfg.volumeDb) : -22;
    const fadeInSec = Math.min(durNum / 3, Number(musicCfg?.fadeInSec) || 2.0).toFixed(3);
    const fadeOutSec = Math.min(durNum / 3, Number(musicCfg?.fadeOutSec) || 3.0);
    const fadeOutStart = Math.max(0, durNum - fadeOutSec).toFixed(3);

    args.push('-stream_loop', '-1', '-ss', String(startSec), '-t', durStr, '-i', musicTrack.filePath);
    const mIdx = nextInputIdx++;

    const musicChainBase = `[${mIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asetpts=PTS-STARTPTS,atrim=0:${durStr},volume=${musicVolDb}dB,afade=t=in:st=0:d=${fadeInSec},afade=t=out:st=${fadeOutStart}:d=${fadeOutSec.toFixed(3)},apad=whole_dur=${durStr}`;

    if (useSidechain) {
      filterChains.push(`${musicChainBase}[music_raw]`);
      filterChains.push(
        `[music_raw][voice_sc]sidechaincompress=threshold=0.04:ratio=4:attack=25:release=350[music_out]`
      );
    } else {
      filterChains.push(`${musicChainBase}[music_out]`);
    }
    mixInputs.push('[music_out]');
    console.log(`[V2 Stage B] Fon muzigi eklendi: ${musicTrack.name} (${musicVolDb}dB, sidechain=${useSidechain})`);
  }

  // SFX stems (only include files that exist on disk)
  const sfxItems = Array.isArray(plan.audioStems.sfx) ? plan.audioStems.sfx : [];
  let activeSfxCount = 0;

  for (let i = 0; i < sfxItems.length; i++) {
    const sfx = sfxItems[i];
    const sfxPath = path.resolve(PROJECT_ROOT, sfx.file || '');
    if (!fs.existsSync(sfxPath)) {
      console.warn(`[V2 Stage B] SFX dosyasi atlandi (bulunamadi): ${sfx.file}`);
      continue;
    }

    args.push('-i', sfxPath);
    const sIdx = nextInputIdx++;
    const delayMs = Math.max(0, Math.round((Number(sfx.atSec) || 0) * 1000));
    const volDb = Number.isFinite(Number(sfx.volumeDb)) ? Number(sfx.volumeDb) : -10;
    const tag = `[sfx_${activeSfxCount++}]`;

    filterChains.push(
      `[${sIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${volDb}dB,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr}${tag}`
    );
    mixInputs.push(tag);
  }

  if (mixInputs.length === 1) {
    filterChains.push(`[voice_main]loudnorm=I=-14:TP=-1.5:LRA=11[aout]`);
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
    '44100',
    '-t',
    durStr,
    '-movflags',
    '+faststart',
    plan.finalOutputPath
  );

  console.log(
    `[V2 Stage B] Dil miksaji (${plan.lang}, ${activeSfxCount} SFX, -14 LUFS) birlestiriliyor...`
  );
  await runFfmpeg(args, `StageB:${plan.lang}`);
  console.log(`[V2 Stage B] Final 16:9 video hazir: ${plan.finalOutputPath}`);

  return {
    outputPath: plan.finalOutputPath,
    lang: plan.lang,
    durationSec: durNum,
    sfxMixed: activeSfxCount,
  };
}
