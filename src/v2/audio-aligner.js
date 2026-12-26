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
  'where',
  'how',
  'although',
  'though',
  'whereas',
  'instead',
  'then',
  'yet',
  'or',
  've',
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
  'nasıl',
  'nereye',
  'neden',
  'hatta',
  'üstelik',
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

  // 2. Protect mid-clause ellipses (... or ..), while allowing sentence-ending ellipses followed by a new sentence to split cleanly
  s = s.replace(/\.{2,}(?!\s+[A-ZÇĞİÖŞÜ"“‘])/g, (m) => DOT_SENTINEL.repeat(m.length));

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

const NO_SPLIT_AFTER_MODIFIER = new Set([
  'yüzlerce', 'binlerce', 'milyonlarca', 'milyarlarca', 'onlarca',
  'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on',
  'her', 'bu', 'şu', 'o', 'tüm', 'bütün', 'hiçbir', 'sadece', 'yalnızca',
  'en', 'çok', 'daha', 'kredi', 'banka', 'kargo', 'gerçek', 'sahte', 'teknik',
  'karşıdaki', 'yeni', 'eski', 'son', 'ilk', 'görüşmek', 'olmak', 'tam',
  'kendi', 'birkaç', 'öne', 'geri', 'ortaya', 'eline', 'adını', 'kimliğini',
  'geleceğini', 'liraya', 'paraya', 'hesabını', 'hayatını', 'karşı', 'doğru',
  'kişisel', 'özel', 'resmi', 'bireysel', 'ticari', 'yabancı', 'hukuki', 'mali',
  'dijital', 'sıradan', 'küçük', 'büyük', 'yüksek', 'düşük', 'ağır',
  'tanımadığı', 'tanımadığın', 'bilmediğin', 'öğrencinin', 'kişinin', 'hesabın', 'bankanın',
  'a', 'an', 'the', 'every', 'each', 'hundreds', 'thousands', 'millions',
]);

const NO_SPLIT_BEFORE_HEAD_NOUN = new Set([
  'kişi', 'kişiye', 'kişinin', 'kişiyi', 'kişiden', 'lira', 'liraya', 'liralık', 'tl', 'dolar', 'euro',
  'mesaj', 'mesajı', 'mesajlar', 'kart', 'kartı', 'kartını', 'numara', 'numaranı',
  'site', 'sitesi', 'sitesinde', 'uygulama', 'şifre', 'şifreyi', 'şifresini', 'kod', 'kodu', 'koda',
  'haneli', 'dakika', 'saniye', 'saat', 'gün', 'yıl', 'kez', 'defa', 'tane', 'adet',
  'üzere', 'olarak', 'bilgi', 'bilgiye', 'kuyumcu', 'dolandırıcıya', 'fabrika', 'fabrikası',
  'adını', 'kimliğini', 'geleceğini', 'sürüyorsun', 'atıyorsun', 'veriyorsun', 'bırakıyorsun',
  'koyuyorsun', 'açıyorsun', 'ediyorsun', 'yapıyorsun', 'oluyorsun', 'geçiyorsun',
  'iban', "iban'ı", "iban'ına", "iban'ından", 'ibanı', 'ibanına', 'ibanından',
  'hesabı', 'hesabına', 'hesabından', 'geçirmez', 'geçmez', 'vermez', 'atmaz',
  'yapmaz', 'bırakmaz', 'koymaz', 'çalışmaz', 'durmaz', 'bitmez', 'kalmaz', 'olmaz', 'etmez',
]);

/**
 * V4.0.2: Prevents splitting right between a quantifier/adjective/number and its immediately following noun
 * (e.g. "Sahada yüzlerce | kişi de..." -> shifts split before "Sahada" / "yüzlerce" so the noun phrase stays whole!).
 */
function adjustSplitForModifierNoun(words, splitIdx, minIdx, maxIdx) {
  let idx = splitIdx;
  for (let guard = 0; guard < 3; guard++) {
    if (idx <= minIdx || idx >= words.length) break;
    const prevRaw = words[idx - 1] || '';
    const nextRaw = words[idx] || '';
    // Never shift across explicit sentence/clause punctuation
    if (/[.!?…;:—–,]["'”’)\]]*$/.test(prevRaw)) break;
    const prevNorm = prevRaw.toLocaleLowerCase('tr-TR').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '');
    const nextNorm = nextRaw.toLocaleLowerCase('tr-TR').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '');
    const isNumMod = /^\d[\d.,]*$/.test(prevNorm);
    const badBoundary =
      NO_SPLIT_AFTER_MODIFIER.has(prevNorm) ||
      isNumMod ||
      NO_SPLIT_BEFORE_HEAD_NOUN.has(nextNorm);
    if (!badBoundary) break;
    if (idx - 1 >= minIdx) {
      idx -= 1;
    } else if (idx + 1 <= maxIdx) {
      idx += 1;
      break;
    } else {
      break;
    }
  }
  return idx;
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

  // Pass 1: Natural punctuation boundary after word[i-1] (priority: : ; — – before , so colon leads cleanly into next scene!)
  let bestPunctIdx = -1;
  let bestPunctScore = Infinity;
  for (let i = minIdx; i <= maxIdx; i++) {
    const prevWord = words[i - 1];
    const curWord = words[i];
    const isColonOrSemi = /[:;]["'”’)\]]*$/.test(prevWord);
    const hasPunctAfterPrev = /[,;:—–]$/.test(prevWord);
    const isDashToken = curWord === '—' || curWord === '–' || curWord === '-';
    if (hasPunctAfterPrev || isDashToken) {
      const dist = Math.abs(i - targetMid);
      // Strongly prefer ":" / ";" boundaries over mid-list commas
      const score = isColonOrSemi ? dist - 6 : dist;
      if (score < bestPunctScore) {
        bestPunctScore = score;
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

  splitAt = adjustSplitForModifierNoun(words, splitAt, minHalfWords, words.length - minHalfWords);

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
    // Split on sentence-ending punctuation including Unicode ellipsis (…) and sentence-breaking ...
    const matches = protectedPara.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*)|[^.!?…]+$/g) || [protectedPara];
    for (const m of matches) {
      const restored = restoreDots(m).trim();
      if (restored) rawSentences.push(restored);
    }
  }

  // Split overly long sentences (or compound semicolon/colon sentences >= 10 words) at natural boundaries
  // V5.1: Priority split right after ":" (":\s+") when both sides have >= 4 words so "tek bir şeye ihtiyaçları var: Kendi adını..."
  // never strands "Kendi adını" at the tail of the first scene!
  const expanded = [];
  for (const sent of rawSentences) {
    let clauseParts = [sent];
    if (countWords(sent) >= 10 && /:\s+/.test(sent)) {
      const colonIdx = sent.search(/:\s+/);
      if (colonIdx > 0) {
        const leftColon = sent.slice(0, colonIdx + 1).trim();
        const rightColon = sent.slice(colonIdx + 1).trim();
        if (countWords(leftColon) >= 4 && countWords(rightColon) >= 4) {
          clauseParts = [leftColon, rightColon];
        }
      }
    }
    const semExpanded = [];
    for (const part of clauseParts) {
      const semParts =
        countWords(part) >= 12 && /;/.test(part)
          ? part
              .split(/;\s+/)
              .map((p, i, arr) => (i < arr.length - 1 ? `${p.trim()};` : p.trim()))
              .filter(Boolean)
          : [part];
      const validSemParts = semParts.length >= 2 && semParts.every((p) => countWords(p) >= 4) ? semParts : [part];
      semExpanded.push(...validSemParts);
    }
    for (const seg of semExpanded) {
      const parts = splitLongSentenceNaturally(seg, {
        maxWords: maxWordsPerScene,
        minHalfWords,
      });
      for (const p of parts) {
        if (p) expanded.push(p);
      }
    }
  }

  // V4.2: Merge short <= 3-word incomplete/predicate-less fragments (e.g. "Seni o ekrana", "İnternette satılan")
  // into adjacent scenes — EXCEPT standalone chronological chapter stamps ("Dakika sıfır.", "Üç ay sonra.", "Bugün.").
  const CHRONO_STAMP_EXEMPT_RX =
    /^(?:dakika\s+(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\d+)|(?:bir|iki|üç|dört|beş|altı|\d+)\s+(?:dakika|saniye|saat|gün|hafta|ay|yıl)\s+sonra|(?:ve\s+)?(?:şimdi\s+)?bugün\p{L}*|ertesi\s+gün|minute\s+(?:zero|one|two|three|four|five|\d+)|\d+\s+(?:minutes?|hours?|days?|months?|years?)\s+later|today)[.!?…]*$/iu;
  const INCOMPLETE_TAIL_RX =
    /(?:ekrana|satılan|olan|edilen|yapılan|gelen|giden|kalan|üretilen|verilen|için|ile|gibi|kadar|doğru|üzere|öne|geri|ortaya|adını|kimliğini|geleceğini|liraya|ve|veya|ama|fakat|ancak|bir|bu|şu|o)$/iu;
  const isWeakShortFragment = (chunk) => {
    const trimmed = String(chunk || '').trim();
    if (!trimmed || CHRONO_STAMP_EXEMPT_RX.test(trimmed)) return false;
    const wc = countWords(trimmed);
    if (wc <= 2) return true;
    if (wc === 3) {
      const noPunct = trimmed.replace(/[.!?…,"'”’)\]]+$/g, '').trim();
      const hasSentenceEnd = /[.!?…]["'”’)\]]*$/.test(trimmed);
      if (!hasSentenceEnd || INCOMPLETE_TAIL_RX.test(noPunct)) return true;
    }
    return false;
  };

  const merged = [];
  for (let i = 0; i < expanded.length; i++) {
    const chunk = expanded[i];
    const wc = countWords(chunk);
    const prev = merged.length > 0 ? merged[merged.length - 1] : '';
    const prevHasSentenceEnd = /[.!?…]["'”’)\]]*$/.test(prev);
    const weakShort = isWeakShortFragment(chunk);
    // If chunk is an incomplete <=3-word opener with NO ending punctuation and there's a next chunk, merge forward
    const hasEndPunct = /[.!?…]["'”’)\]]*$/.test(chunk);
    if (weakShort && !hasEndPunct && i + 1 < expanded.length && countWords(expanded[i + 1]) <= 16) {
      expanded[i + 1] = `${chunk} ${expanded[i + 1]}`.trim();
      continue;
    }
    if (weakShort && merged.length > 0 && (!prevHasSentenceEnd || countWords(prev) <= 15)) {
      merged[merged.length - 1] = `${prev} ${chunk}`.trim();
    } else {
      merged.push(chunk);
    }
  }
  if (merged.length >= 2 && isWeakShortFragment(merged[0]) && countWords(merged[1]) <= 15) {
    merged[1] = `${merged[0]} ${merged[1]}`.trim();
    merged.shift();
  }

  return merged;
}

// V5.0 Shared chronological chapter-stamp / rhetorical-break detectors for Idea-Level Grouping
const CHRONO_STAMP_SCENE_RX =
  /^(?:dakika\s+(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\d+)|(?:bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\d+)\s+(?:dakika|saniye|saat|gün|hafta|ay|yıl)\s+sonra|(?:ve\s+)?(?:şimdi\s+)?bugün(?:e\s+gelelim)?|ertesi\s+gün|minute\s+(?:zero|one|two|three|four|five|\d+)|\d+\s+(?:minutes?|hours?|days?|months?|years?)\s+later|today)[.!?…]*$/iu;

const CLOSING_OUTRO_SCENE_RX =
  /(?:görüşmek\s+üzere|bir\s+sonraki\s+(?:otopsi|bölüm|video)|abone\s+ol|yorumlara\s+yaz|kendine\s+iyi\s+bak|see\s+you\s+in\s+the\s+next|subscribe)/iu;

const NUMBERED_STEP_OPENER_RX =
  /^(?:[1-9]\s*[.,:\-–)]|(?:bir|iki|üç|dört|beş|birinci|ikinci|üçüncü|first|second|third)\s*[:,.\-–])\s*/iu;

// V5.0.1 Mandatory transition-signal opener break: NEVER glue these onto the previous scene's tail!
const TRANSITION_SIGNAL_OPENER_RX =
  /^(?:(?:ve\s+)?şimdi|peki|çünkü|bu\s+yüzden|oysa|işte\s+tam|dakika\s+(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\d+)|(?:bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\d+)\s+(?:dakika|saniye|saat|gün|hafta|ay|yıl)\s+sonra|ertesi\s+gün|now|because|so\s+why|here(?:'s|\s+is))(?=$|[^\p{L}\p{N}])/iu;

export function isChronoStampText(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  return CHRONO_STAMP_SCENE_RX.test(clean);
}

export function startsWithTransitionSignal(text) {
  const clean = String(text || '').trim().toLocaleLowerCase('tr-TR');
  if (!clean) return false;
  return TRANSITION_SIGNAL_OPENER_RX.test(clean);
}

/**
 * V5.0.1 Snappy Idea-Level Grouping:
 * Merges consecutive tiny/fragmented scenes (< 2.8s or < 8 words) into snappy 3.2-5.5s (~8-16 word)
 * complete-thought blocks with a strict 6.5s ceiling while preserving exact Whisper word timestamps (`words: [{ w, t }]`).
 * Strictly preserves:
 *  - Standalone chronological chapter stamps ("Dakika sıfır.", "Üç ay sonra.", "Ve şimdi bugüne gelelim.")
 *  - Mandatory transition-signal openers ("Şimdi...", "Peki...", "Çünkü...", "Bu yüzden...") at exact speech onset!
 *  - Opening hook (first scene <= 5.0s) & final closing farewell scene
 *  - Rhetorical Q -> A breaks (never merges a "?" question with its answer)
 *  - Numbered step openers ("1, / 2, / 3." / "Bir: / İki: / Üç:")
 *  - Explicit paragraph boundaries (when `_paraIdx` metadata is attached)
 */
export function groupIntoIdeaBlocks(
  scenes,
  totalDurationSec = null,
  {
    minDurSec = 2.8,
    minWords = 8,
    targetMinSec = 3.8,
    maxDurSec = 6.5,
    maxWords = 18,
    hookMaxSec = 5.0,
  } = {}
) {
  if (!Array.isArray(scenes) || scenes.length <= 1) return Array.isArray(scenes) ? scenes : [];

  const isLockedStandalone = (sc, idx, arr) => {
    const txt = String(sc?.scriptExcerpt || '').trim();
    if (!txt) return false;
    if (isChronoStampText(txt)) return true;
    if (idx === arr.length - 1 && CLOSING_OUTRO_SCENE_RX.test(txt)) return true;
    return false;
  };

  const endsWithQuestion = (sc) => /\?["'”’)\]]*\s*$/.test(String(sc?.scriptExcerpt || '').trim());
  const startsWithStep = (sc) => NUMBERED_STEP_OPENER_RX.test(String(sc?.scriptExcerpt || '').trim());

  const mergeTwo = (a, b) => {
    const aStart = round3(Number(a.startSec) || 0);
    const bStart = round3(Number(b.startSec) || Number(a.endSec) || aStart);
    const bEnd = round3(Number(b.endSec) || bStart + (Number(b.durationSec) || 0));
    const mergedDur = round3(Math.max(0.3, bEnd - aStart));
    const offsetB = round3(Math.max(0, bStart - aStart));

    const aWords = Array.isArray(a.words) ? a.words.map((w) => ({ w: w.w, t: round3(Number(w.t) || 0) })) : [];
    const bWords = Array.isArray(b.words)
      ? b.words.map((w) => ({ w: w.w, t: round3(Math.min(mergedDur, offsetB + (Number(w.t) || 0))) }))
      : [];
    const mergedWords = [...aWords, ...bWords].sort((x, y) => x.t - y.t);

    return {
      ...a,
      startSec: aStart,
      endSec: bEnd,
      durationSec: mergedDur,
      scriptExcerpt: `${String(a.scriptExcerpt || '').trim()} ${String(b.scriptExcerpt || '').trim()}`.trim(),
      words: mergedWords,
      _paraIdx: b._paraIdx ?? a._paraIdx,
    };
  };

  const canMergePair = (a, b, aIdx, bIdx, arr) => {
    if (!a || !b) return false;
    // Never merge into or out of a chronological chapter stamp or final closing farewell
    if (isLockedStandalone(a, aIdx, arr) || isLockedStandalone(b, bIdx, arr)) return false;
    // V5.0.1: Mandatory transition-signal cut — NEVER glue "Şimdi...", "Peki...", "Çünkü...", "Bu yüzden..." onto previous scene!
    if (startsWithTransitionSignal(b.scriptExcerpt)) return false;
    // Never cross explicit paragraph boundaries unless one side is a tiny broken fragment (<= 4 words)
    const aWords = countWords(a.scriptExcerpt);
    const bWords = countWords(b.scriptExcerpt);
    if (
      Number.isInteger(a._paraIdx) &&
      Number.isInteger(b._paraIdx) &&
      a._paraIdx !== b._paraIdx &&
      aWords > 4 &&
      bWords > 4
    ) {
      return false;
    }
    // Preserve Q -> A dramatic rhythm break & colon reveal breaks (V5.1)
    if (endsWithQuestion(a)) return false;
    if (/:\s*["'”’)\]]*\s*$/.test(String(a.scriptExcerpt || '').trim()) && aWords >= 4 && bWords >= 4) return false;
    // Preserve separate numbered steps (1, / 2, / 3.)
    if (startsWithStep(a) || startsWithStep(b)) return false;

    const aDur = Number(a.durationSec) || Math.max(0, (Number(a.endSec) || 0) - (Number(a.startSec) || 0));
    const bDur = Number(b.durationSec) || Math.max(0, (Number(b.endSec) || 0) - (Number(b.startSec) || 0));
    const combDur = aDur + bDur;
    const combWords = aWords + bWords;

    // Opening hook (first scene): keep crisp in 3.2-5.0s band
    if (aIdx === 0) {
      return (aDur < minDurSec || aWords < minWords) && combDur <= hookMaxSec && combWords <= 16;
    }

    // Never exceed idea-block max ceiling
    if (combDur > maxDurSec || combWords > maxWords) return false;

    // Merge if either scene is a short/micro piece (< 3.5s or < 9 words), OR both are under targetMinSec (5.0s)
    const aNeedsMerge = aDur < minDurSec || aWords < minWords;
    const bNeedsMerge = bDur < minDurSec || bWords < minWords;
    const bothUnderTarget = aDur < targetMinSec && bDur < targetMinSec && combDur <= maxDurSec && combWords <= maxWords;
    return aNeedsMerge || bNeedsMerge || bothUnderTarget;
  };

  let cur = scenes.map((s) => ({ ...s }));
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    const next = [];
    let i = 0;
    while (i < cur.length) {
      if (i + 1 < cur.length && canMergePair(cur[i], cur[i + 1], i, i + 1, cur)) {
        next.push(mergeTwo(cur[i], cur[i + 1]));
        i += 2;
        changed = true;
      } else {
        next.push(cur[i]);
        i += 1;
      }
    }
    cur = next;
    if (!changed) break;
  }

  // Re-index cleanly & strip internal _paraIdx helper property
  const safeTotal = Number.isFinite(Number(totalDurationSec)) ? round3(Number(totalDurationSec)) : null;
  return cur.map((sc, idx) => {
    const startSec = idx === 0 ? 0 : round3(cur[idx - 1].endSec);
    const endSec = idx === cur.length - 1 && safeTotal !== null ? safeTotal : round3(sc.endSec);
    const cleanScene = { ...sc };
    delete cleanScene._paraIdx;
    return {
      ...cleanScene,
      id: `scene_${String(idx + 1).padStart(2, '0')}`,
      startSec,
      endSec,
      durationSec: round3(Math.max(0.3, endSec - startSec)),
    };
  });
}

/**
 * Proportional word-count timing fallback (ffprobe duration-based).
 */
export function buildProportionalScenes(sentences, totalDurationSec, { paragraphIndices = null, groupIdeas = true } = {}) {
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
      ...(Array.isArray(paragraphIndices) && Number.isInteger(paragraphIndices[i]) ? { _paraIdx: paragraphIndices[i] } : {}),
    });
    cursor = end;
  }

  const splitScenes = applyAntiFreezePass(scenes, [], total, { maxSceneSec: groupIdeas ? 6.5 : 7.5 });
  return groupIdeas ? groupIntoIdeaBlocks(splitScenes, total) : splitScenes;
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

  const splitScenes = applyAntiFreezePass(scenes, whisperWords, total, { maxSceneSec: 6.5 });
  const finalScenes = groupIntoIdeaBlocks(splitScenes, total);
  return { scenes: finalScenes, matchedRatio, lowConfidence: false };
}

/**
 * Post-Whisper Anti-Freeze Pass:
 * Prevents frozen cards (> 7.5s) by splitting cleanly on real speech pauses (>= 0.65s)
 * or strong internal sentence/punctuation boundaries while keeping every sub-scene >= 2.0s and >= 3 words
 * and preserving exact contiguous [0..total] timeline and relative words [{ w, t }].
 */
export function applyAntiFreezePass(
  scenes,
  whisperWords = [],
  totalDurationSec = null,
  { maxSceneSec = 7.5, minPauseSec = 0.65, minSubSceneSec = 2.0, minSubWords = 3 } = {}
) {
  if (!Array.isArray(scenes) || scenes.length === 0) return [];
  const absWhisper = Array.isArray(whisperWords) ? whisperWords : [];

  const findBestTextSplitIdx = (words, approxIdx) => {
    const n = words.length;
    if (n < minSubWords * 2) return -1;
    const minI = minSubWords;
    const maxI = n - minSubWords;

    const searchBoundary = (rx, maxDist = n) => {
      let best = -1;
      let bestDist = Infinity;
      for (let i = minI; i <= maxI; i++) {
        if (rx.test(words[i - 1])) {
          const d = Math.abs(i - approxIdx);
          if (d <= maxDist && d < bestDist) {
            bestDist = d;
            best = i;
          }
        }
      }
      return best;
    };

    // Priority 1: sentence terminator (. ! ? …) anywhere valid
    let idx = searchBoundary(/[.!?…]["'”’)\]]*$/);
    if (idx !== -1) return idx;
    // Priority 2: semicolon / colon / dash / comma near target
    idx = searchBoundary(/[;:—–,]["'”’)\]]*$/, Math.max(4, Math.ceil(n * 0.4)));
    if (idx !== -1) return idx;
    // Priority 3: conjunction word near target
    let bestConj = -1;
    let bestConjDist = Infinity;
    for (let i = minI; i <= maxI; i++) {
      const clean = words[i].toLocaleLowerCase('tr-TR').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '');
      if (CONJUNCTION_WORDS.has(clean)) {
        const d = Math.abs(i - approxIdx);
        if (d <= Math.max(4, Math.ceil(n * 0.35)) && d < bestConjDist) {
          bestConjDist = d;
          bestConj = i;
        }
      }
    }
    if (bestConj !== -1) return bestConj;
    // Priority 4: exact pause-projected word index clamped into [minI, maxI], keeping modifier+noun phrases intact
    return adjustSplitForModifierNoun(words, Math.max(minI, Math.min(maxI, Math.round(approxIdx))), minI, maxI);
  };

  const splitSingleScene = (scene) => {
    const startSec = round3(Number(scene.startSec) || 0);
    const endSec = round3(Number(scene.endSec) || startSec + (Number(scene.durationSec) || 0));
    const dur = round3(endSec - startSec);
    if (dur <= maxSceneSec) return null;

    const textWords = String(scene.scriptExcerpt || '').trim().split(/\s+/).filter(Boolean);
    if (textWords.length < minSubWords * 2) return null;

    // Collect timed words inside this scene with both start and end
    let timed = absWhisper
      .filter((w) => Number.isFinite(Number(w?.start)) && Number(w.start) >= startSec - 0.03 && Number(w.start) <= endSec + 0.02)
      .map((w) => ({
        w: String(w.word || w.w || '').trim(),
        start: Number(w.start),
        end: Number.isFinite(Number(w.end)) && Number(w.end) >= Number(w.start) ? Number(w.end) : Number(w.start) + 0.18,
      }))
      .filter((w) => w.w);

    if (timed.length < 2 && Array.isArray(scene.words) && scene.words.length >= 2) {
      timed = scene.words
        .map((w) => ({
          w: String(w.w || w.word || '').trim(),
          start: startSec + (Number(w.t) || 0),
          end: startSec + (Number(w.t) || 0) + (Number.isFinite(Number(w.d)) ? Number(w.d) : 0.18),
        }))
        .filter((w) => w.w)
        .sort((a, b) => a.start - b.start);
    }

    // 1) Look for clearest speech pause >= minPauseSec (0.65s) keeping both halves >= minSubSceneSec (2.0s)
    let bestCutSec = null;
    let bestApproxWordIdx = null;
    let bestGap = 0;

    if (timed.length >= 2) {
      for (let i = 0; i < timed.length - 1; i++) {
        const gap = timed[i + 1].start - timed[i].end;
        if (gap < minPauseSec) continue;
        const candidateCut = round3(Math.max(timed[i].end + 0.02, timed[i + 1].start - 0.05));
        if (candidateCut - startSec < minSubSceneSec || endSec - candidateCut < minSubSceneSec) continue;
        // Prefer the longest genuine pause (slight tie-breaker toward center)
        const centerBias = 1 - Math.abs((candidateCut - startSec) / dur - 0.5) * 0.25;
        const score = gap * centerBias;
        if (score > bestGap) {
          bestGap = score;
          bestCutSec = candidateCut;
          const frac = (i + 1) / timed.length;
          bestApproxWordIdx = frac * textWords.length;
        }
      }
    }

    // 2) Fallback: if scene > maxSceneSec has internal sentence boundary, punctuation (;, :, —, ,),
    //    or natural conjunction / clause pivot ("ve", "ama", "nasıl", "nereye", "çünkü", etc.)
    let splitWordIdx = -1;
    if (bestCutSec !== null) {
      splitWordIdx = findBestTextSplitIdx(textWords, bestApproxWordIdx);
    } else {
      const approxMid = textWords.length / 2;
      const minI = minSubWords;
      const maxI = textWords.length - minSubWords;
      let strongIdx = -1;
      let strongDist = Infinity;

      // Priority A: internal sentence/colon/semicolon/dash/comma punctuation (strongly prioritize ":" / ";" over ",")
      for (let i = minI; i <= maxI; i++) {
        if (/[.!?…;:—–,]["'”’)\]]*$/.test(textWords[i - 1])) {
          const isColonOrSemi = /[.!?…;:]["'”’)\]]*$/.test(textWords[i - 1]);
          const d = Math.abs(i - approxMid) - (isColonOrSemi ? 6 : 0);
          if (d < strongDist) {
            strongDist = d;
            strongIdx = i;
          }
        }
      }

      // Priority B (V4.0.1): natural conjunction or clause-pivot boundary ("ve", "ama", "nasıl", "nereye", etc.)
      if (strongIdx === -1) {
        for (let i = minI; i <= maxI; i++) {
          const cleanW = textWords[i].toLocaleLowerCase('tr-TR').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '');
          if (CONJUNCTION_WORDS.has(cleanW)) {
            const d = Math.abs(i - approxMid);
            // Slightly prefer splitting before "ve" / "ama" / "ancak" / "nasıl" / "nereye" near midpoint
            if (d <= Math.max(5, Math.ceil(textWords.length * 0.42)) && d < strongDist) {
              strongDist = d;
              strongIdx = i;
            }
          }
        }
      }

      // Priority C (V5.0.1 Anti-Freeze Hard Cap): if scene still exceeds maxSceneSec with zero punctuation/conjunctions,
      // split cleanly at the midpoint word boundary (modifier-noun safe!) so NO scene ever exceeds the 6.5s ceiling!
      if (strongIdx === -1 && dur > maxSceneSec) {
        strongIdx = Math.max(minI, Math.min(maxI, Math.round(approxMid)));
      }

      if (strongIdx !== -1) {
        const frac = strongIdx / textWords.length;
        let candidateCut = round3(startSec + dur * frac);
        // Snap candidateCut to matching/nearest Whisper word timestamp when available
        if (timed.length >= 4) {
          const splitToken = textWords[strongIdx].toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]+/gi, '');
          let matchedTimedIdx = -1;
          let bestTokenDist = Infinity;
          const approxTimedIdx = Math.round(frac * timed.length);
          if (splitToken.length >= 2) {
            for (let ti = 1; ti < timed.length - 1; ti++) {
              const tw = timed[ti].w.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]+/gi, '');
              if (tw === splitToken) {
                const dist = Math.abs(ti - approxTimedIdx);
                if (dist <= Math.max(3, Math.ceil(timed.length * 0.25)) && dist < bestTokenDist) {
                  bestTokenDist = dist;
                  matchedTimedIdx = ti;
                }
              }
            }
          }
          const wTargetIdx =
            matchedTimedIdx !== -1
              ? matchedTimedIdx
              : Math.max(1, Math.min(timed.length - 1, approxTimedIdx));
          const snapped = round3(Math.max(startSec + minSubSceneSec, Math.min(endSec - minSubSceneSec, timed[wTargetIdx].start - 0.04)));
          if (snapped - startSec >= minSubSceneSec && endSec - snapped >= minSubSceneSec) {
            candidateCut = snapped;
          }
        }
        if (candidateCut - startSec >= minSubSceneSec && endSec - candidateCut >= minSubSceneSec) {
          bestCutSec = candidateCut;
          splitWordIdx = strongIdx;
        }
      }
      // If Priority A/B boundary fell too close to start/end (< minSubSceneSec), fall back cleanly to midpoint!
      if (bestCutSec === null && dur > maxSceneSec) {
        const midWordIdx = Math.max(minI, Math.min(maxI, Math.round(approxMid)));
        const midCut = round3(startSec + dur * (midWordIdx / textWords.length));
        if (midCut - startSec >= minSubSceneSec && endSec - midCut >= minSubSceneSec) {
          bestCutSec = midCut;
          splitWordIdx = midWordIdx;
        }
      }
    }

    if (bestCutSec === null || splitWordIdx < minSubWords || textWords.length - splitWordIdx < minSubWords) {
      return null;
    }

    // V4.0.2: Guarantee splitWordIdx never cuts between quantifier/modifier and noun ("yüzlerce | kişi")
    const safeSplitIdx = adjustSplitForModifierNoun(textWords, splitWordIdx, minSubWords, textWords.length - minSubWords);
    if (safeSplitIdx !== splitWordIdx) {
      splitWordIdx = safeSplitIdx;
      const newFrac = splitWordIdx / textWords.length;
      const recut = round3(startSec + dur * newFrac);
      if (recut - startSec >= minSubSceneSec && endSec - recut >= minSubSceneSec) {
        bestCutSec = recut;
      }
    }

    const leftText = textWords.slice(0, splitWordIdx).join(' ').trim();
    const rightText = textWords.slice(splitWordIdx).join(' ').trim();
    if (!leftText || !rightText) return null;

    const leftDur = round3(bestCutSec - startSec);
    const rightDur = round3(endSec - bestCutSec);
    const relCut = round3(bestCutSec - startSec);
    const origWords = Array.isArray(scene.words) ? scene.words : [];

    const leftWords = origWords
      .filter((w) => Number(w?.t) <= relCut + 0.02)
      .map((w) => ({ w: w.w, t: round3(Math.max(0, Math.min(leftDur, Number(w.t) || 0))) }));
    const rightWords = origWords
      .filter((w) => Number(w?.t) >= relCut - 0.02)
      .map((w) => ({ w: w.w, t: round3(Math.max(0, Math.min(rightDur, (Number(w.t) || 0) - relCut))) }));

    return [
      {
        ...scene,
        startSec,
        endSec: bestCutSec,
        durationSec: leftDur,
        scriptExcerpt: leftText,
        words: leftWords,
      },
      {
        ...scene,
        startSec: bestCutSec,
        endSec,
        durationSec: rightDur,
        scriptExcerpt: rightText,
        words: rightWords,
      },
    ];
  };

  let current = scenes.map((s) => ({ ...s }));
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    const next = [];
    for (const sc of current) {
      const split = splitSingleScene(sc);
      if (split) {
        next.push(split[0], split[1]);
        changed = true;
      } else {
        next.push(sc);
      }
    }
    current = next;
    if (!changed) break;
  }

  // Re-index IDs cleanly and ensure exact final endSec matches totalDurationSec if provided
  const safeTotal = Number.isFinite(Number(totalDurationSec)) ? round3(Number(totalDurationSec)) : null;
  return current.map((sc, i) => {
    const startSec = i === 0 ? 0 : round3(current[i - 1].endSec);
    const endSec = i === current.length - 1 && safeTotal !== null ? safeTotal : round3(sc.endSec);
    return {
      ...sc,
      id: `scene_${String(i + 1).padStart(2, '0')}`,
      startSec,
      endSec,
      durationSec: round3(Math.max(0.3, endSec - startSec)),
    };
  });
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
  // Preserve explicit paragraph indices (\n\n) so Idea-Level Grouping respects paragraph breaks!
  const rawParas = String(scriptText || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const sentences = [];
  const paragraphIndices = [];
  rawParas.forEach((para, pIdx) => {
    const parts = smartSplitSentences(para, { maxWordsPerScene: 24 });
    for (const s of parts) {
      sentences.push(s);
      paragraphIndices.push(pIdx);
    }
  });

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
        scenes: buildProportionalScenes(sentences, durationSec, { paragraphIndices }),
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
    scenes: buildProportionalScenes(sentences, durationSec, { paragraphIndices }),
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
