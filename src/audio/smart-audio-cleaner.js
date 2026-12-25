import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getAudioDurationSec } from '../services/stitcher.js';
import { transcribeWithWhisper } from '../v2/audio-aligner.js';

const execFileAsync = promisify(execFile);

const round3 = (n) => Number(Number(n).toFixed(3));
const SPEECH_EDGE_GUARD_SEC = 0.045; // 45ms cushion protects soft Turkish consonants (s, ş, f, h)
const MIN_BREATH_GAP_SEC = 0.14;
const BREATH_RAMP_SEC = 0.035; // 35ms smooth volume ramp
const CUT_CROSSFADE_SEC = 0.025; // 25ms crossfade for zero clicks/pops

/**
 * Pure deterministic planner: maps Whisper word timestamps into
 *  - Stage A: de-breath attenuation zones (preserving speech edges by ±45ms)
 *  - Stage B: long dead-silence trims (> maxSilenceSec -> targetSilenceSec)
 *  - Stage C: kept audio spans + exact time mapping
 */
export function buildCleaningPlan(
  words = [],
  totalDurationSec = 0,
  {
    deBreath = true,
    trimLongSilences = true,
    breathAttenuationDb = -20,
    maxSilenceSec = 0.75,
    targetSilenceSec = 0.30,
  } = {}
) {
  const safeTotal = Math.max(0.1, Number(totalDurationSec) || 0.1);
  const safeDb = Math.max(-40, Math.min(-3, Number(breathAttenuationDb) || -20));
  const safeMaxSilence = Math.max(0.35, Math.min(5.0, Number(maxSilenceSec) || 0.75));
  const safeTargetSilence = Math.max(0.12, Math.min(safeMaxSilence - 0.05, Number(targetSilenceSec) || 0.30));

  // Normalize & sort monotonic word intervals
  const cleanWords = (Array.isArray(words) ? words : [])
    .map((w) => {
      const start = Math.max(0, Math.min(safeTotal, Number(w?.start)));
      const end = Math.max(start, Math.min(safeTotal, Number(w?.end)));
      return { word: String(w?.word ?? w?.text ?? '').trim(), start, end };
    })
    .filter((w) => w.word && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Merge overlapping word intervals into clean speech islands
  const speechIslands = [];
  for (const w of cleanWords) {
    if (speechIslands.length === 0 || w.start > speechIslands[speechIslands.length - 1].end) {
      speechIslands.push({ start: w.start, end: w.end });
    } else {
      speechIslands[speechIslands.length - 1].end = Math.max(speechIslands[speechIslands.length - 1].end, w.end);
    }
  }

  const breathZones = [];
  const cuts = [];

  // Inter-word gaps between consecutive speech islands
  for (let i = 0; i < speechIslands.length - 1; i++) {
    const prevEnd = speechIslands[i].end;
    const nextStart = speechIslands[i + 1].start;
    const rawGap = nextStart - prevEnd;
    if (rawGap <= 0.01) continue;

    const gapStart = prevEnd + SPEECH_EDGE_GUARD_SEC;
    const gapEnd = nextStart - SPEECH_EDGE_GUARD_SEC;
    const effectiveGap = gapEnd - gapStart;

    if (deBreath && effectiveGap >= MIN_BREATH_GAP_SEC) {
      breathZones.push({
        start: round3(gapStart),
        end: round3(gapEnd),
        durationSec: round3(effectiveGap),
      });
    }

    if (trimLongSilences && rawGap > safeMaxSilence) {
      // Keep targetSilenceSec centered symmetrically around the cut (half after prev word, half before next word),
      // compensating by CUT_CROSSFADE_SEC because acrossfade overlaps the two joined spans by 25ms.
      const keepTotalWithFade = Math.min(rawGap - 0.06, safeTargetSilence + CUT_CROSSFADE_SEC);
      const halfKeep = Math.max(SPEECH_EDGE_GUARD_SEC + 0.04, keepTotalWithFade / 2);
      const cutStart = round3(prevEnd + halfKeep);
      const cutEnd = round3(nextStart - halfKeep);
      if (cutEnd - cutStart > 0.04) {
        cuts.push({
          start: cutStart,
          end: cutEnd,
          removedSec: round3(cutEnd - cutStart + CUT_CROSSFADE_SEC),
          originalGapSec: round3(rawGap),
        });
      }
    }
  }

  // Optional leading / trailing dead air (> maxSilenceSec)
  if (speechIslands.length > 0) {
    const firstStart = speechIslands[0].start;
    if (deBreath && firstStart - SPEECH_EDGE_GUARD_SEC >= MIN_BREATH_GAP_SEC) {
      breathZones.unshift({
        start: 0,
        end: round3(firstStart - SPEECH_EDGE_GUARD_SEC),
        durationSec: round3(firstStart - SPEECH_EDGE_GUARD_SEC),
      });
    }
    if (trimLongSilences && firstStart > safeMaxSilence) {
      const keepLead = Math.max(0.12, safeTargetSilence * 0.6);
      const cutEnd = round3(firstStart - keepLead);
      if (cutEnd > 0.08) {
        cuts.unshift({
          start: 0,
          end: cutEnd,
          removedSec: round3(cutEnd),
          originalGapSec: round3(firstStart),
          isBoundary: 'leading',
        });
      }
    }

    const lastEnd = speechIslands[speechIslands.length - 1].end;
    const trailingGap = safeTotal - lastEnd;
    if (deBreath && trailingGap - SPEECH_EDGE_GUARD_SEC >= MIN_BREATH_GAP_SEC) {
      breathZones.push({
        start: round3(lastEnd + SPEECH_EDGE_GUARD_SEC),
        end: round3(safeTotal),
        durationSec: round3(safeTotal - (lastEnd + SPEECH_EDGE_GUARD_SEC)),
      });
    }
    if (trimLongSilences && trailingGap > safeMaxSilence) {
      const keepTail = Math.max(0.15, safeTargetSilence * 0.8);
      const cutStart = round3(lastEnd + keepTail);
      if (safeTotal - cutStart > 0.08) {
        cuts.push({
          start: cutStart,
          end: round3(safeTotal),
          removedSec: round3(safeTotal - cutStart),
          originalGapSec: round3(trailingGap),
          isBoundary: 'trailing',
        });
      }
    }
  }

  // Build kept audio spans from cuts
  const sortedCuts = [...cuts].sort((a, b) => a.start - b.start);
  const keptSpans = [];
  let cursor = 0;
  for (const c of sortedCuts) {
    if (c.start > cursor + 0.02) {
      keptSpans.push({ start: round3(cursor), end: round3(c.start) });
    }
    cursor = Math.max(cursor, c.end);
  }
  if (safeTotal > cursor + 0.02) {
    keptSpans.push({ start: round3(cursor), end: round3(safeTotal) });
  }
  if (keptSpans.length === 0) {
    keptSpans.push({ start: 0, end: round3(safeTotal) });
  }

  // Build exact original -> cleaned timeMap
  const timeMap = [];
  let outCursor = 0;
  keptSpans.forEach((sp, idx) => {
    const spanDur = sp.end - sp.start;
    const fadeOverlap = idx > 0 ? Math.min(CUT_CROSSFADE_SEC, spanDur * 0.4) : 0;
    const cleanedStart = Math.max(0, outCursor - fadeOverlap);
    const cleanedEnd = cleanedStart + spanDur;
    timeMap.push({
      origStart: sp.start,
      origEnd: sp.end,
      cleanedStart: round3(cleanedStart),
      cleanedEnd: round3(cleanedEnd),
    });
    outCursor = cleanedEnd;
  });

  const estimatedCleanedDurationSec = round3(Math.max(0.1, outCursor));
  const linearGain = Number(Math.pow(10, safeDb / 20).toFixed(5));

  return {
    totalDurationSec: round3(safeTotal),
    estimatedCleanedDurationSec,
    estimatedSavedSec: round3(Math.max(0, safeTotal - estimatedCleanedDurationSec)),
    breathAttenuationDb: safeDb,
    linearGain,
    maxSilenceSec: safeMaxSilence,
    targetSilenceSec: safeTargetSilence,
    breathZones,
    cuts: sortedCuts,
    keptSpans,
    timeMap,
    breathsAttenuatedCount: breathZones.length,
    silencesTrimmedCount: sortedCuts.length,
  };
}

function buildDeBreathFilterChain(breathZones, linearGain, inputLabel, outputLabel) {
  if (!Array.isArray(breathZones) || breathZones.length === 0) {
    return { filters: [], finalLabel: inputLabel };
  }

  const g = linearGain.toFixed(5);
  const invG = (1 - linearGain).toFixed(5);
  const r = BREATH_RAMP_SEC.toFixed(3);

  // Batch zones in groups of 24 per volume filter so FFmpeg expression trees stay shallow and fast
  const BATCH_SIZE = 24;
  const filters = [];
  let curIn = inputLabel;
  let batchIdx = 0;

  for (let i = 0; i < breathZones.length; i += BATCH_SIZE) {
    const batch = breathZones.slice(i, i + BATCH_SIZE);
    const isLast = i + BATCH_SIZE >= breathZones.length;
    const nextOut = isLast ? outputLabel : `adb${batchIdx++}`;

    // Nested if(between(t,s,e), smoothGain, ...)
    let expr = '1';
    for (let j = batch.length - 1; j >= 0; j--) {
      const z = batch[j];
      const s = z.start.toFixed(3);
      const e = z.end.toFixed(3);
      const safeRamp = Math.min(BREATH_RAMP_SEC, (z.end - z.start) * 0.35).toFixed(3);
      const sr = (z.start + Number(safeRamp)).toFixed(3);
      const er = (z.end - Number(safeRamp)).toFixed(3);
      const rampExpr = `${g}+${invG}*max(0,max((${sr}-t)/${safeRamp},(t-${er})/${safeRamp}))`;
      expr = `if(between(t,${s},${e}),${rampExpr},${expr})`;
    }

    filters.push(`[${curIn}]volume=eval=frame:volume='${expr}'[${nextOut}]`);
    curIn = nextOut;
  }

  return { filters, finalLabel: curIn };
}

function sanitizeCleanName(raw) {
  return String(raw || 'speech')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72) || 'speech';
}

/**
 * Executes the 3-stage Whisper-guided Smart Audio Cleaner:
 *   Stage A: De-breath (-20 dB attenuation with 35ms ramps, ±45ms speech edge protection)
 *   Stage B: Trim dead silences > 0.75s down to ~0.30s with 25ms crossfades
 *   Stage C: Save cleaned master to outputDir (NEVER overwrites original!) + optional -14 LUFS loudnorm
 */
export async function cleanSpeechAudio({
  inputPath,
  outputDir,
  outputName = null,
  outputFormat = 'mp3', // 'mp3' | 'wav'
  words = null,
  deBreath = true,
  trimLongSilences = true,
  breathAttenuationDb = -20,
  maxSilenceSec = 0.75,
  targetSilenceSec = 0.30,
  normalizeLufs = true,
} = {}) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error('Temizlenecek ses dosyası diskte bulunamadı.');
  }

  const originalDurationSec = round3(await getAudioDurationSec(inputPath));
  if (!Number.isFinite(originalDurationSec) || originalDurationSec < 0.2) {
    throw new Error('Ses süresi ffprobe ile ölçülemedi.');
  }

  let resolvedWords = Array.isArray(words) ? words : null;
  let whisperProvider = resolvedWords ? 'provided' : null;

  if (!resolvedWords) {
    const tr = await transcribeWithWhisper(inputPath);
    if (!tr.ok || !Array.isArray(tr.words) || tr.words.length === 0) {
      throw new Error(
        tr.reason || 'Akıllı ses temizleme için GROQ_API_KEY veya OPENAI_API_KEY (Whisper kelime zamanı) gereklidir.'
      );
    }
    resolvedWords = tr.words;
    whisperProvider = tr.provider || 'whisper';
  }

  const plan = buildCleaningPlan(resolvedWords, originalDurationSec, {
    deBreath: Boolean(deBreath),
    trimLongSilences: Boolean(trimLongSilences),
    breathAttenuationDb,
    maxSilenceSec,
    targetSilenceSec,
  });

  const outDir = outputDir || path.join(path.dirname(inputPath), '..', '..', 'output', 'cleaned_audio');
  await fsp.mkdir(outDir, { recursive: true });

  const ext = outputFormat === 'wav' ? '.wav' : '.mp3';
  const baseSlug = sanitizeCleanName(outputName || path.basename(inputPath, path.extname(inputPath)));
  const token = Date.now().toString().slice(-5);
  const cleanedFileName = `${baseSlug}_cleaned_${token}${ext}`;
  const cleanedAudioPath = path.resolve(outDir, cleanedFileName);

  // Absolute guard: NEVER overwrite the source file
  if (path.resolve(inputPath) === cleanedAudioPath) {
    throw new Error('Güvenlik kuralı: Temizlenmiş dosya orijinal ses dosyasının üzerine yazılamaz.');
  }

  const filterParts = [];
  filterParts.push('[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a_base]');

  let currentLabel = 'a_base';

  // Stage A: De-Breath
  if (plan.breathZones.length > 0) {
    const dbChain = buildDeBreathFilterChain(plan.breathZones, plan.linearGain, currentLabel, 'a_debreath');
    filterParts.push(...dbChain.filters);
    currentLabel = dbChain.finalLabel;
  }

  // Stage B: Trim Long Silences with 25ms crossfades
  if (plan.keptSpans.length > 1) {
    const splitOutputs = plan.keptSpans.map((_, idx) => `[sp_in_${idx}]`).join('');
    filterParts.push(`[${currentLabel}]asplit=${plan.keptSpans.length}${splitOutputs}`);

    plan.keptSpans.forEach((sp, idx) => {
      filterParts.push(
        `[sp_in_${idx}]atrim=start=${sp.start.toFixed(3)}:end=${sp.end.toFixed(3)},asetpts=PTS-STARTPTS[seg_${idx}]`
      );
    });

    let accLabel = 'seg_0';
    for (let i = 1; i < plan.keptSpans.length; i++) {
      const nextOut = i === plan.keptSpans.length - 1 ? 'a_trimmed' : `xf_${i}`;
      const prevDur = plan.keptSpans[i - 1].end - plan.keptSpans[i - 1].start;
      const curDur = plan.keptSpans[i].end - plan.keptSpans[i].start;
      const fadeDur = Math.max(0.005, Math.min(CUT_CROSSFADE_SEC, prevDur * 0.4, curDur * 0.4));
      filterParts.push(`[${accLabel}][seg_${i}]acrossfade=d=${fadeDur.toFixed(3)}:c1=tri:c2=tri[${nextOut}]`);
      accLabel = nextOut;
    }
    currentLabel = accLabel;
  } else if (plan.keptSpans.length === 1 && (plan.keptSpans[0].start > 0.02 || plan.keptSpans[0].end < originalDurationSec - 0.02)) {
    const sp = plan.keptSpans[0];
    filterParts.push(
      `[${currentLabel}]atrim=start=${sp.start.toFixed(3)}:end=${sp.end.toFixed(3)},asetpts=PTS-STARTPTS[a_trimmed]`
    );
    currentLabel = 'a_trimmed';
  }

  // Stage C: Optional -14 LUFS loudness normalization
  if (normalizeLufs) {
    filterParts.push(`[${currentLabel}]loudnorm=I=-14:TP=-1.5:LRA=11[a_out]`);
    currentLabel = 'a_out';
  }

  const filterGraph = filterParts.join(';\n');
  const tmpScriptPath = path.join(os.tmpdir(), `td_clean_audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.txt`);

  try {
    await fsp.writeFile(tmpScriptPath, filterGraph, 'utf-8');
    const ffmpegArgs = [
      '-y',
      '-i',
      inputPath,
      '-/filter_complex',
      tmpScriptPath,
      '-map',
      `[${currentLabel}]`,
    ];
    if (ext === '.wav') {
      ffmpegArgs.push('-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', cleanedAudioPath);
    } else {
      ffmpegArgs.push('-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '48000', '-ac', '2', cleanedAudioPath);
    }

    await execFileAsync('ffmpeg', ffmpegArgs, { maxBuffer: 16 * 1024 * 1024 });
  } finally {
    await fsp.unlink(tmpScriptPath).catch(() => {});
  }

  const cleanedDurationSec = round3(await getAudioDurationSec(cleanedAudioPath));
  const savedSec = round3(Math.max(0, originalDurationSec - cleanedDurationSec));
  const st = await fsp.stat(cleanedAudioPath);

  return {
    ok: true,
    cleanedAudioPath,
    cleanedFileName,
    cleanedUrl: `/output/cleaned_audio/${encodeURIComponent(cleanedFileName)}`,
    sizeBytes: st.size,
    originalDurationSec,
    cleanedDurationSec,
    savedSec,
    breathsAttenuatedCount: plan.breathsAttenuatedCount,
    silencesTrimmedCount: plan.silencesTrimmedCount,
    deBreath: Boolean(deBreath),
    trimLongSilences: Boolean(trimLongSilences),
    breathAttenuationDb: plan.breathAttenuationDb,
    maxSilenceSec: plan.maxSilenceSec,
    targetSilenceSec: plan.targetSilenceSec,
    whisperProvider,
    timeMap: plan.timeMap,
  };
}
