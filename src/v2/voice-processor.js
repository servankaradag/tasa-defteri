import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAudio } from '../services/elevenlabs.js';
import { getAudioDurationSec } from '../services/stitcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const SUPPORTED_VOICE_EXTENSIONS = new Set(['.mp3', '.m4a', '.wav', '.aac', '.ogg', '.flac']);

/**
 * Pluggable timestamp extractor interface for local voice recordings.
 * Currently operates in manual-timeline mode (returns null alignment);
 * designed so a local `faster-whisper` adapter can be plugged in later without changing callers.
 */
export async function extractLocalVoiceTimestamps({
  voicePath,
  outAlignmentPath,
  strategy = 'manual',
}) {
  if (strategy === 'faster_whisper') {
    // Future optional hook: spawn local faster-whisper CLI and normalize output to [{ word, start, end }]
    throw new Error('faster-whisper adaptoru henuz aktif edilmedi; strategy="manual" kullanin.');
  }

  // If a pre-computed alignment.json already exists next to the stem, reuse it
  try {
    await fs.access(outAlignmentPath);
    return outAlignmentPath;
  } catch {
    return null;
  }
}

/**
 * Resolves the voice stem for a given language (e.g. 'tr' or 'en').
 * Supports two modes:
 *  - 'local_file': uses a user-recorded MP3/WAV from assets/voice/
 *  - 'elevenlabs': generates speech + word-level alignment via ElevenLabs API (or mock fallback)
 */
export async function prepareVoiceStem({ episode, lang = null, forceAudio = false }) {
  const targetLang = lang || episode.defaultLanguage || 'tr';
  const voiceCfg = episode.audio?.voices?.[targetLang];

  if (!voiceCfg) {
    throw new Error(`Bolum icinde "${targetLang}" dilinde ses yapilandirmasi bulunamadi.`);
  }

  const outDir = path.join(PROJECT_ROOT, 'output', 'v2', episode.id, 'stems', targetLang);
  await fs.mkdir(outDir, { recursive: true });

  if (voiceCfg.mode === 'local_file') {
    const localVoicePath = path.resolve(PROJECT_ROOT, voiceCfg.file);
    const ext = path.extname(localVoicePath).toLowerCase();
    if (!SUPPORTED_VOICE_EXTENSIONS.has(ext)) {
      throw new Error(
        `Desteklenmeyen yerel ses formati (${ext}): ${voiceCfg.file}. Desteklenenler: ${[...SUPPORTED_VOICE_EXTENSIONS].join(', ')}`
      );
    }
    try {
      await fs.access(localVoicePath);
    } catch {
      throw new Error(
        `Yerel ses dosyasi bulunamadi: ${voiceCfg.file}. Dosyayi assets/voice/ altina koyun veya mode: "elevenlabs" kullanin.`
      );
    }

    const durationSec = await getAudioDurationSec(localVoicePath);
    if (!durationSec || durationSec <= 0) {
      throw new Error(`Yerel ses dosyasi okunamadi veya suresi gecersiz: ${voiceCfg.file}`);
    }
    const alignmentPath = await extractLocalVoiceTimestamps({
      voicePath: localVoicePath,
      outAlignmentPath: path.join(outDir, 'alignment.json'),
      strategy: voiceCfg.alignmentStrategy === 'faster_whisper' ? 'faster_whisper' : 'manual',
    });

    console.log(
      `[V2 Ses] Yerel ses yuklendi (${targetLang}, ${ext.slice(1).toUpperCase()}): ${voiceCfg.file} (${durationSec.toFixed(3)}s)`
    );

    return {
      lang: targetLang,
      mode: 'local_file',
      voicePath: localVoicePath,
      alignmentPath,
      durationSec,
    };
  }

  // ElevenLabs mode (or cached audio if already generated and not forceAudio)
  const cachedAudioPath = path.join(outDir, 'audio.mp3');
  const cachedAlignPath = path.join(outDir, 'alignment.json');

  if (!forceAudio) {
    try {
      await fs.access(cachedAudioPath);
      const durationSec = await getAudioDurationSec(cachedAudioPath);
      console.log(`[V2 Ses] Onbellekteki ses kullaniliyor (${targetLang}): ${cachedAudioPath}`);
      return {
        lang: targetLang,
        mode: 'cached',
        voicePath: cachedAudioPath,
        alignmentPath: cachedAlignPath,
        durationSec,
      };
    } catch {
      // Cache miss -> generate below
    }
  }

  const tempScriptPath = path.join(outDir, 'voice_script.json');
  await fs.writeFile(
    tempScriptPath,
    JSON.stringify({ id: `${episode.id}_${targetLang}`, script: voiceCfg.script || '' }, null, 2),
    'utf-8'
  );

  // Respect per-language voiceId override if provided in episode JSON
  const prevVoiceId = process.env.ELEVENLABS_VOICE_ID;
  if (voiceCfg.voiceId && voiceCfg.voiceId.trim()) {
    process.env.ELEVENLABS_VOICE_ID = voiceCfg.voiceId.trim();
  }

  let generated;
  try {
    generated = await generateAudio({
      scriptPath: tempScriptPath,
      outputDir: outDir,
    });
  } finally {
    if (prevVoiceId !== undefined) {
      process.env.ELEVENLABS_VOICE_ID = prevVoiceId;
    }
  }

  const durationSec = await getAudioDurationSec(generated.audioPath);
  return {
    lang: targetLang,
    mode: generated.mode,
    voicePath: generated.audioPath,
    alignmentPath: generated.alignmentPath,
    durationSec,
  };
}
