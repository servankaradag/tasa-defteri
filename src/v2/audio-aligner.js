import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const DOT_SENTINEL = '\uE000';
const MAX_WHISPER_BYTES = 23 * 1024 * 1024; // 23MB safe ceiling (Groq/OpenAI limit is 25MB)

const FILE_AND_DOMAIN_EXTS =
  'js|mjs|cjs|ts|tsx|jsx|mp4|mov|mkv|webm|mp3|m4a|wav|aac|ogg|flac|md|srt|vtt|py|rb|go|rs|java|cpp|cs|php|dev|com|net|org|io|ai|app|co|edu|gov|tr|uk|de|gg|tv|me|xyz|json|html|htm|css|scss|png|jpg|jpeg|webp|svg|gif|pdf|txt|csv|env|yml|yaml|xml|sql|sh|ps1|exe|zip';

const SINGLE_DOT_ABBREVS =
  'Mr|Mrs|Ms|Mx|Dr|Prof|Sr|Jr|St|Mt|vs|etc|approx|est|fig|no|vol|ch|sec|min|hr|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Inc|Ltd|Corp|Co|Dept|Gov|Sen|Rep|Gen|Col|Capt|Sgt|Lt|Rev|Hon|Av|Doç|Yrd|Mah|Cad|Sok|Apt|Tel|Vb|Örn|Bkz';

const MULTI_DOT_ABBREVS_RX = /\b(?:e\.g\.|i\.e\.|a\.m\.|p\.m\.|U\.S\.A\.|U\.S\.|U\.K\.|Ph\.D\.|B\.A\.|M\.A\.|M\.D\.)/gi;

const CONJUNCTION_WORDS = new Set([
  'and',
  'but',
  'so',
  'because',
  'while',
  'which',
  'when',
  'although',
  'though',
  'whereas',
  'instead',
  'then',
  'yet',
  'or',
  'ama',
  'fakat',
  'ancak',
  'çünkü',
  'veya',
  'yoksa',
  'sonra',
  'derken',
  'oysa',
  'lakin',
]);

const SPOKEN_NUMBER_EQUIV = {
  '0': ['zero', 'oh', 'sıfır'],
  '1': ['one', 'bir'],
  '2': ['two', 'iki'],
  '3': ['three', 'üç'],
  '4': ['four', 'dört'],
  '5': ['five', 'beş'],
  '6': ['six', 'altı'],
  '7': ['seven', 'yedi'],
  '8': ['eight', 'sekiz'],
  '9': ['nine', 'dokuz'],
  '10': ['ten', 'on'],
  '11': ['eleven'],
  '12': ['twelve'],
  '15': ['fifteen'],
  '20': ['twenty', 'yirmi'],
  '30': ['thirty', 'otuz'],
  '40': ['forty', 'kırk'],
  '50': ['fifty', 'elli'],
  '55': ['fifty', 'five', 'elli'],
  '60': ['sixty', 'altmış'],
  '70': ['seventy', 'yetmiş'],
  '80': ['eighty', 'seksen'],
  '90': ['ninety', 'doksan'],
  '100': ['hundred', 'yüz'],
  '1000': ['thousand', 'bin'],
  '10000': ['ten', 'thousand', 'bin'],
  '1000000': ['million', 'milyon'],
  '1000000000': ['billion', 'milyar'],
};

const round3 = (n) => Number(Number(n).toFixed(3));

function protectDots(text) {
  let s = String(text || '');

  // 1. Protect full URLs (http://... or https://...)
  s = s.replace(/https?:\/\/[^\s]+/gi, (m) => m.replace(/\./g, DOT_SENTINEL));

  // 2. Protect ellipses (... or ..)
  s = s.replace(/\.{2,}/g, (m) => DOT_SENTINEL.repeat(m.length));

  // 3. Protect multi-dot abbreviations (e.g., i.e., a.m., p.m., U.S., Ph.D.)
  s = s.replace(MULTI_DOT_ABBREVS_RX, (m) => m.replace(/\./g, DOT_SENTINEL));

  // 4. Protect file & library extensions and domains (Rough.js, Node.js, video.mp4, localhost, example.com)
  // Notice: only the dot BEFORE the extension is protected; a trailing sentence period (e.g. "Rough.js.") stays split-safe!
  const extRx = new RegExp(`([a-zA-Z0-9_-]+)\\.(${FILE_AND_DOMAIN_EXTS})(?=\\b|[^a-zA-Z0-9_-]|$)`, 'gi');
  s = s.replace(extRx, `$1${DOT_SENTINEL}$2`);

  // 5. Protect version numbers (v2.5, v1.0.2, 2.0.1)
  s = s.replace(/\b(v?\d+(?:\.\d+)+)\b/gi, (m) => m.replace(/\./g, DOT_SENTINEL));

  // 6. Protect decimal / currency / percentage numbers ($10.50, 55.0%, 3.14, 1,250.5)
  s = s.replace(/([€£$₺]?\d+(?:,\d{3})*)\.(\d+%?)/g, `$1${DOT_SENTINEL}$2`);

  // 7. Protect common single-dot abbreviations (Mr., Dr., vs., etc., Av., Örn.)
  const abbrevRx = new RegExp(`\\b(${SINGLE_DOT_ABBREVS})\\.(?=\\s|$|[a-zA-Z0-9çğıöşüÇĞİÖŞÜ])`, 'gi');
  s = s.replace(abbrevRx, `$1${DOT_SENTINEL}`);

  // 8. Protect single-letter initials before another capitalized word (e.g. "J. K. Rowling", "A. Smith")
  s = s.replace(/\b([A-Z])\.(?=\s+[A-Z])/g, `$1${DOT_SENTINEL}`);

  return s;
}

function restoreDots(text) {
  return String(text || '').replace(new RegExp(DOT_SENTINEL, 'g'), '.');
}

function countWords(str) {
  return String(str || '').trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Splits a single overly long sentence at natural punctuation (, — – ; :) or conjunction boundaries.
 * Never produces fragments shorter than minHalfWords.
 */
function splitLongSentenceNaturally(sentence, { maxWords = 22, minHalfWords = 5, depth = 0 } = {}) {
  const words = String(sentence || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords || depth >= 3) {
    return [words.join(' ')];
  }

  const targetMid = words.length / 2;
  const minIdx = Math.max(minHalfWords, Math.floor(words.length * 0.3));
  const maxIdx = Math.min(words.length - minHalfWords, Math.ceil(words.length * 0.72));

  // Pass 1: Natural punctuation boundary after word[i-1] (, ; : — –)
  let bestPunctIdx = -1;
  let bestPunctDist = Infinity;
  for (let i = minIdx; i <= maxIdx; i++) {
    const prevWord = words[i - 1];
    const curWord = words[i];
    const hasPunctAfterPrev = /[,;:—–]$/.test(prevWord);
    const isDashToken = curWord === '—' || curWord === '–' || curWord === '-';
    if (hasPunctAfterPrev || isDashToken) {
      const dist = Math.abs(i - targetMid);
      if (dist < bestPunctDist) {
        bestPunctDist = dist;
        bestPunctIdx = isDashToken ? i + 1 : i;
      }
    }
  }

  let splitAt = -1;
  if (bestPunctIdx >= minHalfWords && words.length - bestPunctIdx >= minHalfWords) {
    splitAt = bestPunctIdx;
  } else {
    // Pass 2: Natural conjunction boundary before word[i]
    let bestConjIdx = -1;
    let bestConjDist = Infinity;
    for (let i = minIdx; i <= maxIdx; i++) {
      const cleanWord = words[i].toLowerCase().replace(/^["'“(]+|["'”),.;:!?]+$/g, '');
      if (CONJUNCTION_WORDS.has(cleanWord)) {
        const dist = Math.abs(i - targetMid);
        if (dist < bestConjDist) {
          bestConjDist = dist;
          bestConjIdx = i;
        }
      }
    }
    if (bestConjIdx >= minHalfWords && words.length - bestConjIdx >= minHalfWords) {
      splitAt = bestConjIdx;
    }
  }

  if (splitAt === -1) {
    // If extremely long (> 34 words) with zero punctuation/conjunctions, fall back to clean midpoint
    if (words.length > 34) {
      splitAt = Math.round(words.length / 2);
    } else {
      return [words.join(' ')];
    }
  }

  const left = words.slice(0, splitAt).join(' ').trim();
  const right = words.slice(splitAt).join(' ').trim();
  if (!left || !right) return [words.join(' ')];

  return [
    ...splitLongSentenceNaturally(left, { maxWords, minHalfWords, depth: depth + 1 }),
    ...splitLongSentenceNaturally(right, { maxWords, minHalfWords, depth: depth + 1 }),
  ];
}

/**
 * Smart Sentence Splitter:
 * - Preserves Rough.js, 55.0%, v2.5, localhost:3001, $10.50, e.g., Mr., Dr., URLs, file extensions.
 * - Splits overly long sentences only at natural punctuation or conjunction boundaries.
 * - Never leaves 1-2 word orphan fragments.
 */
export function smartSplitSentences(scriptText, { maxWordsPerScene = 22, minHalfWords = 5 } = {}) {
  const normalized = String(scriptText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .trim();
  if (!normalized) return [];

  // Respect explicit paragraph breaks (\n\n+) while normalizing single newlines inside paragraphs
  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const rawSentences = [];
  for (const para of paragraphs) {
    const protectedPara = protectDots(para);
    const matches = protectedPara.match(/[^.!?]+[.!?]+["'”’)\]]*|[^.!?]+$/g) || [protectedPara];
    for (const m of matches) {
      const restored = restoreDots(m).trim();
      if (restored) rawSentences.push(restored);
    }
  }

  // Split overly long sentences at natural punctuation / conjunction boundaries
  const expanded = [];
  for (const sent of rawSentences) {
    const parts = splitLongSentenceNaturally(sent, {
      maxWords: maxWordsPerScene,
      minHalfWords,
    });
    for (const p of parts) {
      if (p) expanded.push(p);
    }
  }

  // Merge orphaned 1-2 word fragments cleanly into neighbor (never leave dangling 1-2 word scenes)
  const merged = [];
  for (const chunk of expanded) {
    const wc = countWords(chunk);
    if (wc <= 2 && merged.length > 0) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${chunk}`.trim();
    } else {
      merged.push(chunk);
    }
  }
  if (merged.length >= 2 && countWords(merged[0]) <= 2) {
    merged[1] = `${merged[0]} ${merged[1]}`.trim();
    merged.shift();
  }

  return merged;
}

/**
 * Proportional word-count timing fallback (ffprobe duration-based).
 */
export function buildProportionalScenes(sentences, totalDurationSec) {
  const total = Math.max(1.5, round3(Number(totalDurationSec) || 1.5));

  if (!Array.isArray(sentences) || sentences.length === 0) {
    const count = Math.max(1, Math.min(12, Math.round(total / 5)));
    const step = round3(total / count);
    const scenes = [];
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      const isLast = i === count - 1;
      const end = isLast ? total : round3(cursor + step);
      scenes.push({
        id: `scene_${String(i + 1).padStart(2, '0')}`,
        startSec: cursor,
        endSec: end,
        durationSec: round3(Math.max(0.5, end - cursor)),
        scriptExcerpt: '',
        words: [],
        template: 'broll_placeholder',
        props: {},
      });
      cursor = end;
    }
    return scenes;
  }

  const wordCounts = sentences.map((s) => Math.max(1, countWords(s)));
  const totalWords = wordCounts.reduce((a, b) => a + b, 0) || 1;

  const scenes = [];
  let cursor = 0;
  for (let i = 0; i < sentences.length; i++) {
    const isLast = i === sentences.length - 1;
    const rawDur = round3((wordCounts[i] / totalWords) * total);
    const minLeftForRest = (sentences.length - 1 - i) * 0.6;
    const dur = isLast
      ? round3(Math.max(0.5, total - cursor))
      : round3(Math.max(0.6, Math.min(rawDur, Math.max(0.6, total - cursor - minLeftForRest))));
    const end = isLast ? total : round3(cursor + dur);

    scenes.push({
      id: `scene_${String(i + 1).padStart(2, '0')}`,
      startSec: cursor,
      endSec: end,
      durationSec: round3(Math.max(0.5, end - cursor)),
      scriptExcerpt: sentences[i],
      words: [],
      template: 'broll_placeholder',
      props: {},
    });
    cursor = end;
  }

  return scenes;
}

// ============================================================================
// WHISPER TRANSCRIPTION (Groq Priority 1 -> OpenAI Priority 2 -> Clean Fallback)
// ============================================================================

export function getWhisperProviderConfig() {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    return {
      provider: 'groq',
      label: 'Groq Whisper',
      endpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
      model: 'whisper-large-v3-turbo',
      apiKey: groqKey,
    };
  }
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (openaiKey) {
    return {
      provider: 'openai',
      label: 'OpenAI Whisper',
      endpoint: 'https://api.openai.com/openai/v1/audio/transcriptions',
      model: 'whisper-1',
      apiKey: openaiKey,
    };
  }
  return null;
}

function getAudioMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a' || ext === '.aac') return 'audio/mp4';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.flac') return 'audio/flac';
  return 'application/octet-stream';
}

async function prepareAudioForWhisper(audioPath) {
  const stat = await fsp.stat(audioPath);
  if (stat.size <= MAX_WHISPER_BYTES) {
    return { uploadPath: audioPath, cleanupPath: null };
  }
  // Compress oversized audio cleanly into a temporary 64k mono MP3 so Whisper API accepts it
  const tmpOut = path.join(os.tmpdir(), `td_whisper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    audioPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-b:a',
    '64k',
    tmpOut,
  ]);
  return { uploadPath: tmpOut, cleanupPath: tmpOut };
}

function normalizeWhisperWords(payload) {
  const words = [];
  if (Array.isArray(payload?.words) && payload.words.length > 0) {
    for (const w of payload.words) {
      const txt = String(w?.word ?? w?.text ?? '').trim();
      const start = Number(w?.start);
      const end = Number(w?.end);
      if (!txt || !Number.isFinite(start)) continue;
      words.push({
        word: txt,
        start: Math.max(0, start),
        end: Number.isFinite(end) && end >= start ? end : start + 0.15,
      });
    }
    return words;
  }

  // Fallback: expand segment-level timestamps proportionally if provider returned only segments
  if (Array.isArray(payload?.segments) && payload.segments.length > 0) {
    for (const seg of payload.segments) {
      const segStart = Number(seg?.start);
      const segEnd = Number(seg?.end);
      if (!Number.isFinite(segStart) || !Number.isFinite(segEnd)) continue;
      if (Array.isArray(seg.words) && seg.words.length > 0) {
        for (const w of seg.words) {
          const txt = String(w?.word ?? w?.text ?? '').trim();
          const s = Number(w?.start);
          const e = Number(w?.end);
          if (!txt || !Number.isFinite(s)) continue;
          words.push({ word: txt, start: Math.max(0, s), end: Number.isFinite(e) && e >= s ? e : s + 0.15 });
        }
      } else {
        const parts = String(seg.text || '').trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) continue;
        const dur = Math.max(0.1, segEnd - segStart);
        const step = dur / parts.length;
        parts.forEach((p, idx) => {
          words.push({
            word: p,
            start: round3(segStart + idx * step),
            end: round3(segStart + (idx + 1) * step),
          });
        });
      }
    }
  }
  return words;
}

export async function transcribeWithWhisper(audioPath, { timeoutMs = 60000 } = {}) {
  const cfg = getWhisperProviderConfig();
  if (!cfg) {
    return { ok: false, provider: null, reason: 'No GROQ_API_KEY or OPENAI_API_KEY configured' };
  }
  if (!audioPath || !fs.existsSync(audioPath)) {
    return { ok: false, provider: cfg.provider, reason: 'Audio file not found on disk' };
  }

  let cleanupPath = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const prep = await prepareAudioForWhisper(audioPath);
    cleanupPath = prep.cleanupPath;
    const audioBuf = await fsp.readFile(prep.uploadPath);
    const mime = getAudioMimeType(prep.uploadPath);
    const fileName = path.basename(prep.uploadPath);

    const form = new FormData();
    form.append('file', new Blob([audioBuf], { type: mime }), fileName);
    form.append('model', cfg.model);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
    form.append('timestamp_granularities[]', 'segment');
    form.append('temperature', '0');

    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        provider: cfg.provider,
        reason: `${cfg.label} HTTP ${res.status}: ${errText.slice(0, 160)}`,
      };
    }

    const data = await res.json();
    const words = normalizeWhisperWords(data);
    if (words.length === 0) {
      return {
        ok: false,
        provider: cfg.provider,
        reason: `${cfg.label} returned no word timestamps`,
      };
    }

    return {
      ok: true,
      provider: cfg.provider,
      label: cfg.label,
      model: cfg.model,
      detectedLanguage: data?.language || null,
      words,
      text: String(data?.text || '').trim(),
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      provider: cfg.provider,
      reason: err?.name === 'AbortError' ? `${cfg.label} timed out` : err?.message || 'Whisper request failed',
    };
  } finally {
    if (cleanupPath) {
      await fsp.unlink(cleanupPath).catch(() => {});
    }
  }
}

// ============================================================================
// FUZZY / TOKEN ALIGNMENT (Preserves Clean Written Script + Exact Whisper Times)
// ============================================================================

function tokenizeForAlignment(str) {
  // Split compound tokens like "Rough.js", "v2.5", "localhost:3001", "$10,000" into comparable alphanumeric tokens
  return String(str || '')
    .replace(/(\d),(\d{3})/g, '$1$2')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü]+/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  let prev = new Array(bl + 1);
  let curr = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

function tokenSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1.0;

  // Number <-> spoken word match (e.g. "0" <-> "zero", "10000" <-> "thousand")
  if (SPOKEN_NUMBER_EQUIV[a]?.includes(b) || SPOKEN_NUMBER_EQUIV[b]?.includes(a)) {
    return 0.85;
  }

  // Substring match for minor inflection / plural / extension differences
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) {
    return 0.8;
  }

  const maxLen = Math.max(a.length, b.length);
  if (maxLen <= 2) return 0;
  const dist = levenshtein(a, b);
  const sim = 1 - dist / maxLen;
  return sim >= 0.65 ? sim : 0;
}

/**
 * Aligns clean written script sentences to Whisper word timestamps via monotonic banded DP.
 * Keeps the user's exact spelling (Rough.js, $10,000, FFmpeg) while locking startSec/endSec to real audio.
 */
export function alignSentencesToWhisperWords(sentences, whisperWords, totalDurationSec) {
  const total = Math.max(1.5, round3(Number(totalDurationSec) || 1.5));
  if (!Array.isArray(sentences) || sentences.length === 0) {
    return { scenes: buildProportionalScenes([], total), matchedRatio: 0 };
  }
  if (!Array.isArray(whisperWords) || whisperWords.length === 0) {
    return { scenes: buildProportionalScenes(sentences, total), matchedRatio: 0 };
  }

  // Expand script sentences into flat token list
  const scriptTokens = [];
  const sentenceTokenRanges = [];
  sentences.forEach((sent, sIdx) => {
    const startT = scriptTokens.length;
    const toks = tokenizeForAlignment(sent);
    for (const tok of toks) {
      scriptTokens.push({ tok, sIdx });
    }
    sentenceTokenRanges.push({ startT, endT: scriptTokens.length, count: Math.max(1, toks.length) });
  });

  // Expand Whisper words into flat token list carrying exact timestamps
  const whisperTokens = [];
  for (const w of whisperWords) {
    const toks = tokenizeForAlignment(w.word);
    if (toks.length === 0) continue;
    const step = (w.end - w.start) / toks.length;
    toks.forEach((tok, idx) => {
      whisperTokens.push({
        tok,
        start: round3(w.start + idx * step),
        end: round3(w.start + (idx + 1) * step),
      });
    });
  }

  const N = scriptTokens.length;
  const M = whisperTokens.length;
  if (N === 0 || M === 0) {
    return { scenes: buildProportionalScenes(sentences, total), matchedRatio: 0 };
  }

  // Banded Needleman-Wunsch monotonic sequence alignment
  const ratio = M / N;
  const band = Math.min(Math.max(N, M), Math.max(48, Math.ceil(Math.abs(N - M) * 1.25) + 45));
  const GAP_PENALTY = -0.35;
  const MISMATCH_PENALTY = -0.5;
  const NEG_INF = -1e9;

  // Store sparse band rows using Maps or flat arrays per row for memory efficiency
  const rowOffsets = new Int32Array(N + 1);
  const rowLens = new Int32Array(N + 1);
  const dpRows = new Array(N + 1);
  const btRows = new Array(N + 1); // 1 = diag, 2 = up (skip script), 3 = left (skip whisper)

  for (let i = 0; i <= N; i++) {
    const center = Math.round(i * ratio);
    const jMin = Math.max(0, center - band);
    const jMax = Math.min(M, center + band);
    rowOffsets[i] = jMin;
    rowLens[i] = jMax - jMin + 1;
    const row = new Float32Array(rowLens[i]);
    row.fill(NEG_INF);
    dpRows[i] = row;
    btRows[i] = new Uint8Array(rowLens[i]);
  }

  const getDp = (i, j) => {
    const off = rowOffsets[i];
    const idx = j - off;
    if (idx < 0 || idx >= rowLens[i]) return NEG_INF;
    return dpRows[i][idx];
  };

  // Base cases
  for (let j = rowOffsets[0]; j < rowOffsets[0] + rowLens[0]; j++) {
    dpRows[0][j - rowOffsets[0]] = j * GAP_PENALTY;
    btRows[0][j - rowOffsets[0]] = 3;
  }
  dpRows[0][0] = 0;
  btRows[0][0] = 0;

  for (let i = 1; i <= N; i++) {
    const jMin = rowOffsets[i];
    const jMax = jMin + rowLens[i] - 1;
    const sTok = scriptTokens[i - 1].tok;

    for (let j = jMin; j <= jMax; j++) {
      let best = NEG_INF;
      let dir = 0;

      // Up (delete script token)
      const up = getDp(i - 1, j) + GAP_PENALTY;
      if (up > best) {
        best = up;
        dir = 2;
      }

      // Left (insert whisper token)
      if (j > 0) {
        const left = getDp(i, j - 1) + GAP_PENALTY;
        if (left > best) {
          best = left;
          dir = 3;
        }

        // Diag (match/mismatch)
        const sim = tokenSimilarity(sTok, whisperTokens[j - 1].tok);
        const sub = sim > 0 ? sim * 2.0 : MISMATCH_PENALTY;
        const diag = getDp(i - 1, j - 1) + sub;
        if (diag > best) {
          best = diag;
          dir = 1;
        }
      }

      dpRows[i][j - jMin] = best;
      btRows[i][j - jMin] = dir;
    }
  }

  // Backtrack from (N, M)
  const scriptToWhisper = new Int32Array(N).fill(-1);
  let ci = N;
  let cj = M;
  while (ci > 0 || cj > 0) {
    const off = rowOffsets[ci];
    const idx = cj - off;
    const dir = idx >= 0 && idx < rowLens[ci] ? btRows[ci][idx] : ci > 0 ? 2 : 3;
    if (dir === 1 && ci > 0 && cj > 0) {
      const sim = tokenSimilarity(scriptTokens[ci - 1].tok, whisperTokens[cj - 1].tok);
      if (sim > 0) {
        scriptToWhisper[ci - 1] = cj - 1;
      }
      ci--;
      cj--;
    } else if (dir === 2 && ci > 0) {
      ci--;
    } else if (cj > 0) {
      cj--;
    } else {
      break;
    }
  }

  // Extract raw [start, end] per sentence from matched Whisper tokens
  let matchedSentenceCount = 0;
  const rawBounds = sentences.map((sent, sIdx) => {
    const { startT, endT, count } = sentenceTokenRanges[sIdx];
    const matchedIndices = [];
    for (let t = startT; t < endT; t++) {
      if (scriptToWhisper[t] >= 0) matchedIndices.push(scriptToWhisper[t]);
    }
    if (matchedIndices.length === 0) {
      return { matched: false, start: null, end: null, wordCount: count };
    }
    matchedSentenceCount++;
    const firstW = whisperTokens[matchedIndices[0]];
    const lastW = whisperTokens[matchedIndices[matchedIndices.length - 1]];
    return {
      matched: true,
      start: firstW.start,
      end: Math.max(firstW.end, lastW.end),
      wordCount: count,
    };
  });

  const matchedRatio = matchedSentenceCount / sentences.length;
  if (matchedRatio < 0.25) {
    return {
      scenes: buildProportionalScenes(sentences, total),
      matchedRatio,
      lowConfidence: true,
    };
  }

  // Interpolate any unmatched sentences cleanly between nearest matched anchors
  let idx = 0;
  while (idx < rawBounds.length) {
    if (rawBounds[idx].matched) {
      idx++;
      continue;
    }
    const runStart = idx;
    while (idx < rawBounds.length && !rawBounds[idx].matched) idx++;
    const runEnd = idx; // exclusive

    const leftAnchorTime = runStart > 0 ? rawBounds[runStart - 1].end : 0;
    const rightAnchorTime = runEnd < rawBounds.length ? rawBounds[runEnd].start : total;
    const span = Math.max(0.5 * (runEnd - runStart), rightAnchorTime - leftAnchorTime);
    const totalRunWords = rawBounds
      .slice(runStart, runEnd)
      .reduce((acc, r) => acc + Math.max(1, r.wordCount), 0);

    let cursor = leftAnchorTime;
    for (let k = runStart; k < runEnd; k++) {
      const share = (Math.max(1, rawBounds[k].wordCount) / totalRunWords) * span;
      rawBounds[k].start = round3(cursor);
      rawBounds[k].end = round3(cursor + share);
      cursor += share;
    }
  }

  // Convert rawBounds into contiguous, gap-free timeline cuts [0 .. total]
  const cuts = new Array(sentences.length + 1);
  cuts[0] = 0;
  cuts[sentences.length] = total;

  for (let i = 1; i < sentences.length; i++) {
    const prevEnd = Number(rawBounds[i - 1].end);
    const nextStart = Number(rawBounds[i].start);
    // Cut right as next sentence starts (50ms lead-in if there's a pause, otherwise midpoint)
    let cut;
    if (nextStart >= prevEnd) {
      cut = Math.max(prevEnd, nextStart - 0.05);
    } else {
      cut = (prevEnd + nextStart) / 2;
    }
    cuts[i] = round3(Math.max(0, Math.min(total, cut)));
  }

  // Enforce strict monotonicity and >= 0.45s minimum scene duration
  const MIN_DUR = Math.min(0.45, total / Math.max(1, sentences.length * 1.5));
  for (let i = 1; i < sentences.length; i++) {
    const minAllowed = round3(cuts[i - 1] + MIN_DUR);
    const maxAllowed = round3(total - (sentences.length - i) * MIN_DUR);
    if (cuts[i] < minAllowed) cuts[i] = Math.min(minAllowed, maxAllowed);
    if (cuts[i] > maxAllowed) cuts[i] = maxAllowed;
  }

  const scenes = sentences.map((sent, i) => {
    const startSec = round3(cuts[i]);
    const endSec = round3(cuts[i + 1]);
    const durationSec = round3(Math.max(0.3, endSec - startSec));

    // Attach scene-local Whisper word timestamps [{ w, t }] relative to scene startSec
    const localWords = [];
    const seenKeys = new Set();

    // 1) Collect Whisper words whose start lies within this scene window
    for (let j = 0; j < whisperWords.length; j++) {
      const ww = whisperWords[j];
      const wStart = Number(ww?.start);
      if (!Number.isFinite(wStart)) continue;
      if (wStart < startSec - 0.03 || wStart > endSec + 0.02) continue;
      const cleanW = String(ww?.word || '').trim();
      if (!cleanW) continue;
      const relT = round3(Math.max(0, Math.min(durationSec, wStart - startSec)));
      const key = `${cleanW.toLowerCase()}|${Math.round(relT * 20)}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      localWords.push({ w: cleanW, t: relT });
    }

    // 2) Also ensure matched script tokens (preserving exact script spelling like Rough.js / $10,000) are included
    const { startT, endT } = sentenceTokenRanges[i];
    for (let tIdx = startT; tIdx < endT; tIdx++) {
      const wIdx = scriptToWhisper[tIdx];
      if (wIdx < 0) continue;
      const wt = whisperTokens[wIdx];
      const relT = round3(Math.max(0, Math.min(durationSec, wt.start - startSec)));
      const sTok = scriptTokens[tIdx].tok;
      const key = `${sTok}|${Math.round(relT * 20)}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      localWords.push({ w: sTok, t: relT });
    }

    localWords.sort((a, b) => a.t - b.t);

    return {
      id: `scene_${String(i + 1).padStart(2, '0')}`,
      startSec,
      endSec,
      durationSec,
      scriptExcerpt: sent,
      words: localWords,
      template: 'broll_placeholder',
      props: {},
    };
  });

  return { scenes, matchedRatio, lowConfidence: false };
}

/**
 * Main entrypoint:
 * 1) Splits script cleanly using smartSplitSentences.
 * 2) If audioPath exists & GROQ_API_KEY or OPENAI_API_KEY is set, transcribes with Whisper and
 *    fuzzy-aligns clean written sentences to exact millisecond word timestamps.
 * 3) On missing key, API failure, or low alignment confidence, cleanly falls back to ffprobe proportional timing.
 */
export async function alignScriptToAudio({
  scriptText = '',
  audioPath = '',
  durationSec = 10,
  lang = 'en',
  onLog = () => {},
} = {}) {
  const isTr = lang === 'tr';
  const sentences = smartSplitSentences(scriptText);

  if (sentences.length === 0) {
    const scenes = buildProportionalScenes([], durationSec);
    return {
      scenes,
      syncMeta: {
        mode: 'estimated',
        provider: 'ffprobe',
        label: isTr ? 'Senkron: Tahmini' : 'Sync: Estimated',
        fallbackReason: 'Empty script',
        matchedRatio: 0,
        alignedAt: new Date().toISOString(),
      },
    };
  }

  const whisperCfg = getWhisperProviderConfig();
  if (whisperCfg && audioPath && fs.existsSync(audioPath)) {
    onLog(
      isTr
        ? `[Ses Senkronu] ${whisperCfg.label} (${whisperCfg.model}) ile kelime zaman damgaları alınıyor...`
        : `[Audio Sync] Transcribing word timestamps via ${whisperCfg.label} (${whisperCfg.model})...`
    );

    const tx = await transcribeWithWhisper(audioPath);
    if (tx.ok && tx.words?.length > 0) {
      const aligned = alignSentencesToWhisperWords(sentences, tx.words, durationSec);
      if (!aligned.lowConfidence) {
        const pct = Math.round(aligned.matchedRatio * 100);
        onLog(
          isTr
            ? `[Ses Senkronu] ${tx.label} hizalaması tamamlandı (${sentences.length} sahne, %${pct} kelime eşleşmesi).`
            : `[Audio Sync] ${tx.label} alignment complete (${sentences.length} scenes, ${pct}% sentence match).`
        );
        return {
          scenes: aligned.scenes,
          syncMeta: {
            mode: 'whisper',
            provider: tx.provider,
            model: tx.model,
            detectedLanguage: tx.detectedLanguage,
            label: isTr ? 'Senkron: Whisper' : 'Sync: Whisper',
            matchedRatio: Number(aligned.matchedRatio.toFixed(3)),
            fallbackReason: null,
            alignedAt: new Date().toISOString(),
          },
        };
      }

      const reason = 'Script tokens did not closely match Whisper transcript';
      onLog(
        isTr
          ? `[Ses Senkronu] Whisper eşleşme oranı düşük (%${Math.round(aligned.matchedRatio * 100)}) → Tahmini senkrona geçildi.`
          : `[Audio Sync] Low Whisper script match (${Math.round(aligned.matchedRatio * 100)}%) → Falling back to estimated sync.`
      );
      return {
        scenes: buildProportionalScenes(sentences, durationSec),
        syncMeta: {
          mode: 'estimated',
          provider: 'ffprobe',
          label: isTr ? 'Senkron: Tahmini' : 'Sync: Estimated',
          matchedRatio: Number(aligned.matchedRatio.toFixed(3)),
          fallbackReason: reason,
          alignedAt: new Date().toISOString(),
        },
      };
    }

    onLog(
      isTr
        ? `[Ses Senkronu] Whisper kullanılamadı (${tx.reason}) → Tahmini senkrona geçildi.`
        : `[Audio Sync] Whisper unavailable (${tx.reason}) → Falling back to estimated sync.`
    );
    return {
      scenes: buildProportionalScenes(sentences, durationSec),
      syncMeta: {
        mode: 'estimated',
        provider: 'ffprobe',
        label: isTr ? 'Senkron: Tahmini' : 'Sync: Estimated',
        matchedRatio: 0,
        fallbackReason: tx.reason,
        alignedAt: new Date().toISOString(),
      },
    };
  }

  return {
    scenes: buildProportionalScenes(sentences, durationSec),
    syncMeta: {
      mode: 'estimated',
      provider: 'ffprobe',
      label: isTr ? 'Senkron: Tahmini' : 'Sync: Estimated',
      matchedRatio: 0,
      fallbackReason: whisperCfg ? 'Audio file missing' : 'No GROQ_API_KEY or OPENAI_API_KEY configured',
      alignedAt: new Date().toISOString(),
    },
  };
}
