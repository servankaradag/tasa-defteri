import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import fetch from 'node-fetch';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const round3 = (num) => Number(Number(num).toFixed(3));

/**
 * Checks whether an environment value is unset or still a placeholder.
 */
function isPlaceholder(value) {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    trimmed === '' ||
    trimmed === 'your_key_here' ||
    trimmed === 'your_voice_id_here' ||
    trimmed.startsWith('your_')
  );
}

/**
 * Parses ElevenLabs character-level alignment arrays into word-level timestamps.
 */
export function parseAlignmentToWords(payload) {
  if (Array.isArray(payload?.words) && payload.words.length > 0) {
    return payload.words
      .map((item) => ({
        word: String(item.word ?? item.text ?? '').trim(),
        start: round3(item.start ?? item.start_time ?? 0),
        end: round3(item.end ?? item.end_time ?? item.start ?? 0),
      }))
      .filter((item) => item.word.length > 0);
  }

  const alignment = payload?.alignment || payload?.normalized_alignment;
  if (!alignment || !Array.isArray(alignment.characters)) {
    throw new Error('ElevenLabs yanitinda gecerli alignment verisi bulunamadi.');
  }

  const {
    characters,
    character_start_times_seconds: starts = [],
    character_end_times_seconds: ends = [],
  } = alignment;

  const words = [];
  let currentWord = '';
  let wordStart = 0;
  let wordEnd = 0;

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    const start = typeof starts[i] === 'number' ? starts[i] : wordEnd;
    const end = typeof ends[i] === 'number' ? ends[i] : start;

    if (/^\s$/.test(ch)) {
      if (currentWord.length > 0) {
        words.push({
          word: currentWord,
          start: round3(wordStart),
          end: round3(Math.max(wordEnd, wordStart + 0.04)),
        });
        currentWord = '';
      }
      continue;
    }

    if (currentWord.length === 0) {
      wordStart = start;
    }
    currentWord += ch;
    wordEnd = end;
  }

  if (currentWord.length > 0) {
    words.push({
      word: currentWord,
      start: round3(wordStart),
      end: round3(Math.max(wordEnd, wordStart + 0.04)),
    });
  }

  return words;
}

/**
 * Generates deterministic, natural-paced mock word timestamps for offline testing.
 */
function buildMockAlignment(scriptText) {
  const tokens = scriptText.trim().split(/\s+/).filter(Boolean);
  const words = [];
  let cursor = 0.15;

  for (const token of tokens) {
    const cleanLen = token.replace(/[.,!?;:'"()…-]/g, '').length || 1;
    const duration = Math.min(0.72, Math.max(0.20, 0.09 + cleanLen * 0.044));
    const start = round3(cursor);
    const end = round3(cursor + duration);

    words.push({ word: token, start, end });

    let pause = 0.04;
    if (/[.!?…]$/.test(token)) {
      pause = 0.34;
    } else if (/[,;:]$/.test(token)) {
      pause = 0.16;
    }
    cursor = end + pause;
  }

  return { words, totalDurationSec: round3(cursor + 0.25) };
}

/**
 * Generates a silent valid MP3 file of the requested duration using FFmpeg.
 */
function createSilentMp3(outputPath, durationSec) {
  return new Promise((resolve, reject) => {
    const args = [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=44100:cl=mono',
      '-t',
      String(durationSec),
      '-c:a',
      'libmp3lame',
      '-q:a',
      '9',
      outputPath,
    ];

    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => {
      reject(new Error(`Mock MP3 olusturulamadi (ffmpeg bulunamadi): ${err.message}`));
    });
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg mock MP3 cikis kodu ${code}: ${stderr.slice(-400)}`));
      }
    });
  });
}

/**
 * Resolves scriptPath and outputDir for an episodeId (or falls back to default data/script.json).
 */
export function resolveEpisodePaths(episodeId = null) {
  if (episodeId) {
    const safeId = String(episodeId).trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(safeId)) {
      throw new Error(`Gecersiz bolum kimligi: ${episodeId}`);
    }
    return {
      episodeId: safeId,
      scriptPath: path.join(PROJECT_ROOT, 'data', 'episodes', `${safeId}.json`),
      outputDir: path.join(PROJECT_ROOT, 'output', 'episodes', safeId),
    };
  }
  return {
    episodeId: null,
    scriptPath: path.join(PROJECT_ROOT, 'data', 'script.json'),
    outputDir: path.join(PROJECT_ROOT, 'output'),
  };
}

/**
 * Generates audio (audio.mp3) and word-level timestamps (alignment.json)
 * via ElevenLabs API, or falls back to Mock mode if credentials are missing.
 */
export async function generateAudio({
  episodeId = null,
  scriptPath = null,
  outputDir = null,
} = {}) {
  const resolved = resolveEpisodePaths(episodeId);
  const targetScriptPath = scriptPath || resolved.scriptPath;
  const targetOutputDir = outputDir || resolved.outputDir;

  await fs.mkdir(targetOutputDir, { recursive: true });

  const scriptRaw = await fs.readFile(targetScriptPath, 'utf-8');
  const scriptData = JSON.parse(scriptRaw);
  const text = scriptData.script?.trim();
  if (!text) {
    throw new Error(`${path.basename(targetScriptPath)} icerisinde "script" metni bos.`);
  }

  const audioPath = path.join(targetOutputDir, 'audio.mp3');
  const alignmentPath = path.join(targetOutputDir, 'alignment.json');

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;

  if (isPlaceholder(apiKey) || isPlaceholder(voiceId)) {
    console.log('[ElevenLabs] API anahtari veya Voice ID tanimli degil -> Mock modu calistiriliyor...');
    const { words, totalDurationSec } = buildMockAlignment(text);
    await createSilentMp3(audioPath, totalDurationSec);
    await fs.writeFile(alignmentPath, JSON.stringify(words, null, 2), 'utf-8');
    console.log(`[ElevenLabs Mock] ${words.length} kelime uretildi (${totalDurationSec}s).`);
    console.log(`[ElevenLabs Mock] Ses: ${audioPath}`);
    console.log(`[ElevenLabs Mock] Zamanlama: ${alignmentPath}`);
    return { mode: 'mock', words, audioPath, alignmentPath };
  }

  const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId.trim())}/with-timestamps`;
  console.log(`[ElevenLabs] API istegi gonderiliyor (model: eleven_multilingual_v2)...`);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey.trim(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.55,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`ElevenLabs API hatasi (${response.status}): ${errText}`);
  }

  const data = await response.json();
  if (!data.audio_base64) {
    throw new Error('ElevenLabs yanitinda audio_base64 alani eksik.');
  }

  const audioBuffer = Buffer.from(data.audio_base64, 'base64');
  await fs.writeFile(audioPath, audioBuffer);

  const words = parseAlignmentToWords(data);
  await fs.writeFile(alignmentPath, JSON.stringify(words, null, 2), 'utf-8');

  const totalSec = words.length > 0 ? words[words.length - 1].end : 0;
  console.log(`[ElevenLabs] ${words.length} kelime islendi (${totalSec}s).`);
  console.log(`[ElevenLabs] Ses kaydedildi: ${audioPath}`);
  console.log(`[ElevenLabs] Zamanlama kaydedildi: ${alignmentPath}`);

  return { mode: 'api', words, audioPath, alignmentPath };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const args = process.argv.slice(2);
  const epFlagIdx = args.indexOf('--episode');
  const episodeId = epFlagIdx !== -1 ? args[epFlagIdx + 1] : null;

  generateAudio({ episodeId }).catch((err) => {
    console.error('[ElevenLabs Hatasi]', err.message);
    process.exitCode = 1;
  });
}
